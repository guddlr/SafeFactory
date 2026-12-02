"""One bounded live review; prints safe diagnostics only, never credentials."""
import asyncio
from uuid import uuid4
import httpx
from app.review import Attempt, evidence, read_scenario, generate_review


async def main():
    attempt = Attempt(attemptId=uuid4(), scenarioId='s02', caseId='20211229114001ZKOF59', solved=True, seconds=20,
                      log=[{'target': 'hazard', 'action': a} for a in ('install', 'power_off', 'lock', 'install')])
    sc = read_scenario(attempt)
    facts, _ = evidence(sc, attempt)
    try:
        result = await asyncio.wait_for(generate_review(facts, sc, attempt), timeout=15)
        print('Live review OK: two validated review fields')
        print(result['confirmed'])
        print(result['improvement'])
    except httpx.HTTPStatusError as exc:
        print(f'Live review failed: HTTP {exc.response.status_code}')
        raise SystemExit(1)
    except Exception as exc:
        print(f'Live review failed: {type(exc).__name__}')
        raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())
