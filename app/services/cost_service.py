from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.pricing import ModelPricing

USD_TO_INR_RATE = 85.0

# Default per-1M token pricing (USD). Local providers default to 0.0.
DEFAULT_MODEL_PRICING: list[dict[str, float | str | None]] = [
    {
        "provider": "openai",
        "model": "gpt-4o",
        "input_cost_per_1m_usd": 2.50,
        "output_cost_per_1m_usd": 10.00,
        "cached_input_cost_per_1m_usd": 1.25,
    },
    {
        "provider": "openai",
        "model": "gpt-4o-mini",
        "input_cost_per_1m_usd": 0.15,
        "output_cost_per_1m_usd": 0.60,
        "cached_input_cost_per_1m_usd": 0.075,
    },
    {
        "provider": "openai",
        "model": "gpt-4.1",
        "input_cost_per_1m_usd": 2.00,
        "output_cost_per_1m_usd": 8.00,
        "cached_input_cost_per_1m_usd": 0.50,
    },
    {
        "provider": "openai",
        "model": "gpt-4.1-mini",
        "input_cost_per_1m_usd": 0.40,
        "output_cost_per_1m_usd": 1.60,
        "cached_input_cost_per_1m_usd": 0.10,
    },
    {
        "provider": "anthropic",
        "model": "claude-3-5-sonnet-20241022",
        "input_cost_per_1m_usd": 3.00,
        "output_cost_per_1m_usd": 15.00,
        "cached_input_cost_per_1m_usd": 0.30,
    },
    {
        "provider": "anthropic",
        "model": "claude-3-5-haiku-20241022",
        "input_cost_per_1m_usd": 0.80,
        "output_cost_per_1m_usd": 4.00,
        "cached_input_cost_per_1m_usd": 0.08,
    },
    {
        "provider": "anthropic",
        "model": "claude-sonnet-4-20250514",
        "input_cost_per_1m_usd": 3.00,
        "output_cost_per_1m_usd": 15.00,
        "cached_input_cost_per_1m_usd": 0.30,
    },
    {
        "provider": "gemini",
        "model": "gemini-2.5-flash",
        "input_cost_per_1m_usd": 0.15,
        "output_cost_per_1m_usd": 0.60,
        "cached_input_cost_per_1m_usd": 0.0375,
    },
    {
        "provider": "gemini",
        "model": "gemini-2.5-pro",
        "input_cost_per_1m_usd": 1.25,
        "output_cost_per_1m_usd": 10.00,
        "cached_input_cost_per_1m_usd": 0.3125,
    },
]


@dataclass(frozen=True)
class CostCalculationResult:
    cost_usd: float | None
    cost_inr: float | None
    pricing_available: bool


async def ensure_default_pricing(db: AsyncSession) -> None:
    """Seed default model pricing entries if absent."""
    existing_count = len((await db.scalars(select(ModelPricing.id).limit(1))).all())
    if existing_count > 0:
        return
    for entry in DEFAULT_MODEL_PRICING:
        db.add(
            ModelPricing(
                provider=str(entry["provider"]),
                model=str(entry["model"]),
                input_cost_per_1m_usd=float(entry["input_cost_per_1m_usd"] or 0.0),
                output_cost_per_1m_usd=float(entry["output_cost_per_1m_usd"] or 0.0),
                cached_input_cost_per_1m_usd=(
                    float(entry["cached_input_cost_per_1m_usd"])
                    if entry["cached_input_cost_per_1m_usd"] is not None
                    else None
                ),
            )
        )
    await db.commit()


async def calculate_cost_usd(
    db: AsyncSession,
    *,
    provider: str | None,
    model: str | None,
    input_tokens: int | None,
    output_tokens: int | None,
    cached_tokens: int | None = None,
) -> CostCalculationResult:
    """Compute estimated USD/INR cost from actual token counts and pricing registry."""
    if input_tokens is None and output_tokens is None:
        return CostCalculationResult(cost_usd=None, cost_inr=None, pricing_available=False)

    norm_provider = (provider or "").lower().strip()
    norm_model = (model or "").strip()

    if norm_provider in {"ollama", "vllm"}:
        return CostCalculationResult(cost_usd=0.0, cost_inr=0.0, pricing_available=True)

    pricing = await db.scalar(
        select(ModelPricing).where(
            ModelPricing.provider == norm_provider,
            ModelPricing.model == norm_model,
        )
    )
    if pricing is None and norm_model:
        # Match by model name prefix/exact fallback across registry defaults
        for entry in DEFAULT_MODEL_PRICING:
            if entry["model"] == norm_model or norm_model.startswith(str(entry["model"])):
                pricing = ModelPricing(
                    provider=str(entry["provider"]),
                    model=str(entry["model"]),
                    input_cost_per_1m_usd=float(entry["input_cost_per_1m_usd"] or 0.0),
                    output_cost_per_1m_usd=float(entry["output_cost_per_1m_usd"] or 0.0),
                    cached_input_cost_per_1m_usd=(
                        float(entry["cached_input_cost_per_1m_usd"])
                        if entry["cached_input_cost_per_1m_usd"] is not None
                        else None
                    ),
                )
                break

    if pricing is None:
        return CostCalculationResult(cost_usd=None, cost_inr=None, pricing_available=False)

    in_tok = max(0, input_tokens or 0)
    out_tok = max(0, output_tokens or 0)
    cached_tok = max(0, min(in_tok, cached_tokens or 0))
    uncached_in = in_tok - cached_tok

    cached_rate = (
        pricing.cached_input_cost_per_1m_usd
        if pricing.cached_input_cost_per_1m_usd is not None
        else pricing.input_cost_per_1m_usd
    )
    usd = (
        (uncached_in / 1_000_000.0) * pricing.input_cost_per_1m_usd
        + (cached_tok / 1_000_000.0) * cached_rate
        + (out_tok / 1_000_000.0) * pricing.output_cost_per_1m_usd
    )
    usd_rounded = round(usd, 8)
    return CostCalculationResult(
        cost_usd=usd_rounded,
        cost_inr=round(usd_rounded * USD_TO_INR_RATE, 6),
        pricing_available=True,
    )
