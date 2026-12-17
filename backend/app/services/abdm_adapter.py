from abc import ABC, abstractmethod
from typing import Any

MOCK_LABEL = "MOCK_ABDM_SYNTHETIC_DATA - not live ABDM, not certified"


class ABDMAdapter(ABC):
    """Interface for an ABDM integration.

    Replace MockABDMAdapter with a real adapter once sandbox credentials and
    ABDM certification are available. Application logic only calls this interface.
    """

    @abstractmethod
    def get_link_status(self, abha_id: str) -> dict[str, Any]:
        ...

    @abstractmethod
    def fetch_health_records(self, abha_id: str) -> dict[str, Any]:
        ...


class MockABDMAdapter(ABDMAdapter):
    """Deterministic mock adapter using synthetic data only."""

    def get_link_status(self, abha_id: str) -> dict[str, Any]:
        return {
            "mock": True,
            "source": "mock_abdm",
            "label": MOCK_LABEL,
            "abha_id": abha_id,
            "status": "linked",
        }

    def fetch_health_records(self, abha_id: str) -> dict[str, Any]:
        return {
            "mock": True,
            "source": "mock_abdm",
            "label": MOCK_LABEL,
            "abha_id": abha_id,
            "records": [
                {
                    "id": f"mock-{abha_id}-1",
                    "type": "synthetic_lab_report",
                    "title": "Synthetic Complete Blood Count",
                    "date": "2026-01-15",
                    "summary": "Synthetic sample report. Not real patient data.",
                },
                {
                    "id": f"mock-{abha_id}-2",
                    "type": "synthetic_prescription",
                    "title": "Synthetic Prescription",
                    "date": "2026-02-02",
                    "summary": "Synthetic sample prescription. Not real patient data.",
                },
            ],
        }


def get_abdm_adapter() -> ABDMAdapter:
    return MockABDMAdapter()
