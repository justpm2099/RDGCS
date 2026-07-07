# RDGCS Agent Worker

This service owns AI workflow work that benefits from Python:

- Intent interpretation experiments.
- Script/story parsing.
- Future adapters for ViMax and story-shot-agent.
- Long-running creative workflow steps.

Run locally:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn rdgcs_agent.main:app --reload --host 127.0.0.1 --port 21110
```
