from sqlalchemy import Float, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ModelPricing(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Per-million-token pricing registry configurable by users."""

    __tablename__ = "model_pricing"
    __table_args__ = (
        UniqueConstraint("provider", "model", name="uq_pricing_provider_model"),
    )

    provider: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    model: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    input_cost_per_1m_usd: Mapped[float] = mapped_column(Float, nullable=False)
    output_cost_per_1m_usd: Mapped[float] = mapped_column(Float, nullable=False)
    cached_input_cost_per_1m_usd: Mapped[float | None] = mapped_column(Float, nullable=True)
