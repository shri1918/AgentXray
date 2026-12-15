from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.auth import User
from app.models.pricing import ModelPricing
from app.schemas.analytics import (
    AnalyticsSummaryResponse,
    GpuMetricsResponse,
    ModelPricingResponse,
    ModelPricingUpsertRequest,
)
from app.services.analytics_service import compute_analytics_summary
from app.services.cost_service import ensure_default_pricing
from app.services.gpu_service import get_gpu_metrics
from app.services.project_service import require_project_access

router = APIRouter(tags=["analytics-and-gpu"])


@router.get("/api/v1/analytics/overview", response_model=AnalyticsSummaryResponse)
async def get_global_analytics(
    project_id: str | None = Query(default=None),
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsSummaryResponse:
    """Return aggregated analytics across the user's projects or a selected project."""
    if project_id is not None:
        await require_project_access(db, project_id, current_user.id, min_role="viewer")
    return await compute_analytics_summary(
        db,
        user_id=current_user.id,
        project_id=project_id,
        days=days,
    )


@router.get(
    "/api/v1/projects/{project_id}/analytics",
    response_model=AnalyticsSummaryResponse,
)
async def get_project_analytics(
    project_id: str,
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsSummaryResponse:
    """Return analytics scoped to a single authorized project."""
    await require_project_access(db, project_id, current_user.id, min_role="viewer")
    return await compute_analytics_summary(
        db,
        user_id=current_user.id,
        project_id=project_id,
        days=days,
    )


@router.get("/api/v1/pricing", response_model=list[ModelPricingResponse])
async def list_model_pricing(
    _current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ModelPricingResponse]:
    """List model pricing entries (seeding defaults if empty)."""
    await ensure_default_pricing(db)
    rows = await db.scalars(
        select(ModelPricing).order_by(ModelPricing.provider.asc(), ModelPricing.model.asc())
    )
    return [ModelPricingResponse.model_validate(item) for item in rows.all()]


@router.put("/api/v1/pricing", response_model=ModelPricingResponse)
async def upsert_model_pricing(
    payload: ModelPricingUpsertRequest,
    _current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ModelPricingResponse:
    """Create or update manual pricing for a provider/model pair."""
    provider = payload.provider.lower().strip()
    model = payload.model.strip()
    existing = await db.scalar(
        select(ModelPricing).where(
            ModelPricing.provider == provider,
            ModelPricing.model == model,
        )
    )
    if existing is None:
        existing = ModelPricing(
            provider=provider,
            model=model,
            input_cost_per_1m_usd=payload.input_cost_per_1m_usd,
            output_cost_per_1m_usd=payload.output_cost_per_1m_usd,
            cached_input_cost_per_1m_usd=payload.cached_input_cost_per_1m_usd,
        )
        db.add(existing)
    else:
        existing.input_cost_per_1m_usd = payload.input_cost_per_1m_usd
        existing.output_cost_per_1m_usd = payload.output_cost_per_1m_usd
        existing.cached_input_cost_per_1m_usd = payload.cached_input_cost_per_1m_usd
    await db.commit()
    await db.refresh(existing)
    return ModelPricingResponse.model_validate(existing)


@router.get("/api/v1/gpu/metrics", response_model=GpuMetricsResponse)
async def read_gpu_metrics(
    simulate: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
) -> GpuMetricsResponse:
    """Return real NVIDIA GPU metrics when available, or explicit simulator telemetry."""
    return get_gpu_metrics(force_simulator=simulate)
