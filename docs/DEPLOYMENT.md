# Deployment

**Recommended for the presentation: run offline on the laptop** (`scripts\demo.ps1`, see README). It needs no
internet, no account and no hosting, and it uses the RTX 5050.

Hosting is optional. Nothing below has been done: each step that creates an account, uploads data or makes the
app reachable from the internet needs the owner's yes first.

## The container (`Dockerfile`)
One image: the built web app, the FastAPI backend, `data/app.db`, `data/web/` (48 MB of images) and
`data/derived/`. Not included: raw scenes (`data/big`), `_source/`, the model, `data/state.db`, secrets.
No API keys are needed.

```powershell
docker build -t lake-monitor .
docker run --rm -p 7860:7860 lake-monitor
```
Open http://localhost:7860. Build it on this laptop: `data/` is not in git, so a clone alone cannot build it.

Status: written, **not yet built or run** (Docker Desktop was not running on 2026-12-11).

Settings (environment variables):
- `PORT` (default 7860).
- `LAKES_SECURE_COOKIE=1` when the site is served over HTTPS (every free host below is HTTPS).
- `LAKES_STATE_DB` (default `/app/state/state.db`): accounts, reviews, traces. Mount a volume at `/app/state` to
  keep them; without one they are lost when the container restarts.

First admin inside a running container (asks for the password):
`docker exec -it <container> python -m app.manage create-user <name> --role admin`

## Free hosting options (from general knowledge, not checked online: confirm on each host's pricing page first)
| Host | Free tier | Fit |
|---|---|---|
| Hugging Face Spaces (Docker) | Free CPU Space, can be private; sleeps when idle; no persistent disk on the free tier | Good for a read-only showcase. Upload the image's files to a Space repo (large files via its LFS). Open the `*.hf.space` address directly: inside the huggingface.co page frame the strict session cookie is likely not sent, so sign-in may fail there |
| Render (Docker web service) | Free instance sleeps after inactivity (slow first load); no persistent disk on free | Works from a GitHub repo, but `data/` is not in this repo, so it would need a separate data source |
| Your laptop | Free | Best performance; what the app was built and tested for |

Hosted, the app is visible to anyone with the link unless the host keeps it private, and anyone can register as a
viewer (`/api/auth/register`). Reviews and accounts on a free host disappear on restart. The 3D intro runs in
the visitor's browser, so a weak visitor computer gets the static image instead.
