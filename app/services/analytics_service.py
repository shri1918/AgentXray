import math
from collections import defaultdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.auth import OrganizationMember
from app.models.project import Project
from app.models.telemetry import Trace
from app.schemas.analytics import (
    AnalyticsSummaryResponse,
    LatencyBucket,
    ModelUsageItem,
    ProviderBreakdownItem,
    TimeSeriesBucket,
)
from app.schemas.telemetry import TraceResponse
from app.services.cost_service import USD_TO_INR_RATE


def _percentile(sorted_values: list[float], pct: float) -> float | None:
    if not sorted_values:
        return None
    idx = max(0, min(len(sorted_values) - 1, math.ceil(pct * len(sorted_values)) - 1))
    return round(sorted_values[idx], 3)


def _latency_bucket_label(duration_ms: float) -> str:
    if duration_ms < 100:
        return "<100ms"
    if duration_ms < 500:
        return "100-500ms"
    if duration_ms < 1000:
        return "0.5-1s"
    if duration_ms < 3000:
        return "1-3s"
    return ">3s"


async def compute_analytics_summary(
    db: AsyncSession,
    *,
    user_id: str,
    project_id: str | None = None,
    days: int = 7,
) -> AnalyticsSummaryResponse:
    """Compute real analytics metrics over persisted traces accessible to user_id."""
    proj_stmt = (
        select(Project.id)
        .join(
            OrganizationMember,
            OrganizationMember.organization_id == Project.organization_id,
        )
        .where(OrganizationMember.user_id == user_id)
    )
    accessible_project_ids = list((await db.scalars(proj_stmt)).all())
    if project_id is not None:
        if project_id not in accessible_project_ids:
            accessible_project_ids = []
        else:
            accessible_project_ids = [project_id]

    if not accessible_project_ids:
        return AnalyticsSummaryResponse(
            total_requests=0,
            successful_requests=0,
            failed_requests=0,
            error_rate=0.0,
            avg_latency_ms=None,
            p95_latency_ms=None,
            total_input_tokens=0,
            total_output_tokens=0,
            total_cached_tokens=0,
            total_tokens=0,
            estimated_cost_usd=0.0,
            estimated_cost_inr=0.0,
            cost_unavailable_count=0,
            active_projects=0,
            provider_distribution=[],
            model_usage=[],
            requests_over_time=[],
            latency_distribution=[
                LatencyBucket(bucket=b, count=0)
                for b in ["<100ms", "100-500ms", "0.5-1s", "1-3s", ">3s"]
            ],
            most_expensive_traces=[],
            slowest_traces=[],
            recent_traces=[],
        )

    cutoff = datetime.now(UTC) - timedelta(days=days)
    traces = list(
        (
            await db.scalars(
                select(Trace)
                .where(
                    Trace.project_id.in_(accessible_project_ids),
                    Trace.started_at >= cutoff,
                )
                .order_by(Trace.started_at.desc())
            )
        ).all()
    )

    total_requests = len(traces)
    successful = sum(1 for t in traces if t.status == "ok")
    failed = sum(1 for t in traces if t.status == "error")
    error_rate = round((failed / total_requests) * 100.0, 2) if total_requests else 0.0

    durations = sorted(float(t.duration_ms) for t in traces if t.duration_ms is not None)
    avg_latency = round(sum(durations) / len(durations), 3) if durations else None
    p95_latency = _percentile(durations, 0.95)

    total_in = sum(t.input_tokens or 0 for t in traces)
    total_out = sum(t.output_tokens or 0 for t in traces)
    total_cached = sum(t.cached_tokens or 0 for t in traces)
    total_tokens = total_in + total_out

    cost_usd = round(sum(t.estimated_cost_usd or 0.0 for t in traces), 8)
    cost_inr = round(cost_usd * USD_TO_INR_RATE, 4)
    cost_unavailable = sum(1 for t in traces if t.estimated_cost_usd is None)
    active_projects = len({t.project_id for t in traces}) or len(accessible_project_ids)

    provider_map: dict[str, dict[str, float | int]] = defaultdict(
        lambda: {"count": 0, "tokens": 0, "cost_usd": 0.0}
    )
    model_map: dict[tuple[str, str], dict[str, object]] = defaultdict(
        lambda: {
            "count": 0,
            "input_tokens": 0,
            "output_tokens": 0,
            "cost_usd": 0.0,
            "latencies": [],
        }
    )
    time_map: dict[str, dict[str, object]] = defaultdict(
        lambda: {
            "total": 0,
            "errors": 0,
            "latencies": [],
            "tokens": 0,
            "cost_usd": 0.0,
        }
    )
    latency_counts = {
        "<100ms": 0,
        "100-500ms": 0,
        "0.5-1s": 0,
        "1-3s": 0,
        ">3s": 0,
    }

    for t in traces:
        prov = t.provider or "custom"
        mod = t.model or "unspecified"
        t_tokens = (t.input_tokens or 0) + (t.output_tokens or 0)
        t_cost = t.estimated_cost_usd or 0.0

        provider_map[prov]["count"] += 1
        provider_map[prov]["tokens"] += t_tokens
        provider_map[prov]["cost_usd"] += t_cost

        m_entry = model_map[(mod, prov)]
        m_entry["count"] = int(m_entry["count"]) + 1
        m_entry["input_tokens"] = int(m_entry["input_tokens"]) + (t.input_tokens or 0)
        m_entry["output_tokens"] = int(m_entry["output_tokens"]) + (t.output_tokens or 0)
        m_entry["cost_usd"] = float(m_entry["cost_usd"]) + t_cost
        if t.duration_ms is not None:
            m_entry["latencies"].append(float(t.duration_ms))  # type: ignore[attr-defined]
            latency_counts[_latency_bucket_label(float(t.duration_ms))] += 1

        ts = t.started_at
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        bucket_key = ts.strftime("%Y-%m-%d %H:00") if days <= 3 else ts.strftime("%Y-%m-%d")
        tb = time_map[bucket_key]
        tb["total"] = int(tb["total"]) + 1
        if t.status == "error":
            tb["errors"] = int(tb["errors"]) + 1
        if t.duration_ms is not None:
            tb["latencies"].append(float(t.duration_ms))  # type: ignore[attr-defined]
        tb["tokens"] = int(tb["tokens"]) + t_tokens
        tb["cost_usd"] = float(tb["cost_usd"]) + t_cost

    provider_distribution = [
        ProviderBreakdownItem(
            provider=prov,
            count=int(vals["count"]),
            tokens=int(vals["tokens"]),
            cost_usd=round(float(vals["cost_usd"]), 6),
        )
        for prov, vals in sorted(
            provider_map.items(),
            key=lambda kv: kv[1]["count"],
            reverse=True,
        )
    ]

    model_usage = []
    for (mod, prov), vals in sorted(
        model_map.items(),
        key=lambda kv: int(kv[1]["count"]),
        reverse=True,
    ):
        lats: list[float] = vals["latencies"]  # type: ignore[assignment]
        model_usage.append(
            ModelUsageItem(
                model=mod,
                provider=prov,
                count=int(vals["count"]),
                input_tokens=int(vals["input_tokens"]),
                output_tokens=int(vals["output_tokens"]),
                cost_usd=round(float(vals["cost_usd"]), 6),
                avg_latency_ms=round(sum(lats) / len(lats), 2) if lats else None,
            )
        )

    requests_over_time = []
    for bucket in sorted(time_map.keys()):
        vals = time_map[bucket]
        lats = vals["latencies"]  # type: ignore[assignment]
        requests_over_time.append(
            TimeSeriesBucket(
                bucket=bucket,
                total=int(vals["total"]),
                errors=int(vals["errors"]),
                avg_latency_ms=round(sum(lats) / len(lats), 2) if lats else None,
                tokens=int(vals["tokens"]),
                cost_usd=round(float(vals["cost_usd"]), 6),
            )
        )

    most_expensive = [
        TraceResponse.model_validate(t)
        for t in sorted(
            [t for t in traces if t.estimated_cost_usd is not None],
            key=lambda x: x.estimated_cost_usd or 0.0,
            reverse=True,
        )[:5]
    ]
    slowest = [
        TraceResponse.model_validate(t)
        for t in sorted(
            [t for t in traces if t.duration_ms is not None],
            key=lambda x: x.duration_ms or 0.0,
            reverse=True,
        )[:5]
    ]
    recent = [TraceResponse.model_validate(t) for t in traces[:10]]

    return AnalyticsSummaryResponse(
        total_requests=total_requests,
        successful_requests=successful,
        failed_requests=failed,
        error_rate=error_rate,
        avg_latency_ms=avg_latency,
        p95_latency_ms=p95_latency,
        total_input_tokens=total_in,
        total_output_tokens=total_out,
        total_cached_tokens=total_cached,
        total_tokens=total_tokens,
        estimated_cost_usd=cost_usd,
        estimated_cost_inr=cost_inr,
        cost_unavailable_count=cost_unavailable,
        active_projects=active_projects,
        provider_distribution=provider_distribution,
        model_usage=model_usage,
        requests_over_time=requests_over_time,
        latency_distribution=[
            LatencyBucket(bucket=b, count=c) for b, c in latency_counts.items()
        ],
        most_expensive_traces=most_expensive,
        slowest_traces=slowest,
        recent_traces=recent,
    )
