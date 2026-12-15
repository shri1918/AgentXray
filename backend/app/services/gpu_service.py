import math
import time
from datetime import UTC, datetime

from app.schemas.analytics import GpuDeviceMetrics, GpuMetricsResponse


def _read_real_nvidia_gpus() -> GpuMetricsResponse | None:
    """Query local NVIDIA GPUs via pynvml when available; returns None if unavailable."""
    try:
        import pynvml  # type: ignore[import-not-found]
    except ImportError:
        return None

    try:
        pynvml.nvmlInit()
    except Exception:
        return None

    try:
        count = int(pynvml.nvmlDeviceGetCount())
        if count <= 0:
            return None
        raw_driver = pynvml.nvmlSystemGetDriverVersion()
        driver_version = (
            raw_driver.decode("utf-8") if isinstance(raw_driver, bytes) else str(raw_driver)
        )
        devices: list[GpuDeviceMetrics] = []
        for idx in range(count):
            handle = pynvml.nvmlDeviceGetHandleByIndex(idx)
            raw_name = pynvml.nvmlDeviceGetName(handle)
            name = raw_name.decode("utf-8") if isinstance(raw_name, bytes) else str(raw_name)
            util = pynvml.nvmlDeviceGetUtilizationRates(handle)
            mem = pynvml.nvmlDeviceGetMemoryInfo(handle)

            temp_c: float | None = None
            try:
                temp_c = float(
                    pynvml.nvmlDeviceGetTemperature(handle, pynvml.NVML_TEMPERATURE_GPU)
                )
            except Exception:
                pass

            power_w: float | None = None
            power_limit_w: float | None = None
            try:
                power_w = round(pynvml.nvmlDeviceGetPowerUsage(handle) / 1000.0, 1)
                power_limit_w = round(
                    pynvml.nvmlDeviceGetEnforcedPowerLimit(handle) / 1000.0, 1
                )
            except Exception:
                pass

            mem_used_mb = round(mem.used / (1024.0 * 1024.0), 1)
            mem_total_mb = round(mem.total / (1024.0 * 1024.0), 1)
            vram_pct = round((mem.used / mem.total) * 100.0, 1) if mem.total else 0.0

            devices.append(
                GpuDeviceMetrics(
                    index=idx,
                    name=name,
                    gpu_utilization_pct=float(util.gpu),
                    vram_utilization_pct=vram_pct,
                    memory_used_mb=mem_used_mb,
                    memory_total_mb=mem_total_mb,
                    temperature_c=temp_c,
                    power_watts=power_w,
                    power_limit_watts=power_limit_w,
                )
            )
        return GpuMetricsResponse(
            is_simulated=False,
            source="pynvml",
            driver_version=driver_version,
            devices=devices,
            timestamp=datetime.now(UTC),
        )
    except Exception:
        return None
    finally:
        try:
            pynvml.nvmlShutdown()
        except Exception:
            pass


def _build_simulated_gpu_metrics() -> GpuMetricsResponse:
    """Return deterministic, smoothly varying simulated GPU metrics for non-NVIDIA hosts."""
    phase = time.time() / 4.0
    gpu_util = round(42.0 + 18.0 * math.sin(phase), 1)
    vram_total = 24576.0
    vram_used = round(9216.0 + 1024.0 * math.cos(phase * 0.7), 1)
    vram_pct = round((vram_used / vram_total) * 100.0, 1)
    temp_c = round(58.0 + 4.5 * math.sin(phase * 0.5), 1)
    power_w = round(165.0 + 35.0 * math.sin(phase), 1)

    return GpuMetricsResponse(
        is_simulated=True,
        source="simulator",
        driver_version="simulated-nvml-1.0",
        devices=[
            GpuDeviceMetrics(
                index=0,
                name="Simulated NVIDIA RTX 4090 (Local Simulator Mode)",
                gpu_utilization_pct=gpu_util,
                vram_utilization_pct=vram_pct,
                memory_used_mb=vram_used,
                memory_total_mb=vram_total,
                temperature_c=temp_c,
                power_watts=power_w,
                power_limit_watts=450.0,
            )
        ],
        timestamp=datetime.now(UTC),
    )


def get_gpu_metrics(*, force_simulator: bool = False) -> GpuMetricsResponse:
    """Return real NVIDIA GPU metrics when available, or explicit simulator telemetry."""
    if not force_simulator:
        real = _read_real_nvidia_gpus()
        if real is not None:
            return real
    return _build_simulated_gpu_metrics()
