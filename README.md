# Interview website · hosting release

Separate from the project repository. Reuses the local website UI and Groq interview logic. It does not import the course corpus or candidate transcripts. This demo needs a Groq API key and a reviewer access password; neither goes into Git or the submission transcript.

## Render setup (choose Free for a preview)

1. Upload only this folder's contents to a separate repository. In Render, choose **New → Web Service**, select that repository and use the Python runtime. If the files are at the root, leave Root Directory blank.
2. **Build Command:** `pip install -r requirements.txt`  
   **Start Command:** `python -m uvicorn hosted:app --host 0.0.0.0 --port "$PORT" --workers 1 --no-access-log --lifespan off`  
   **Health Check Path:** `/healthz`
3. Set `GROQ_API_KEY` and `REVIEWER_PASSWORD` as dashboard secrets. Choose a separate password with at least 16 characters, not the Groq key. `GROQ_MODEL` defaults to `openai/gpt-oss-20b`. Render supplies `PORT` and `RENDER_EXTERNAL_HOSTNAME`; do not override the latter for the first deployment. No service is created by copying these files.
4. Check the displayed total before deploying. Without selecting a paid plan or adding a payment method, stay within the platform's quotas. Free services can sleep; an in-progress interview can be lost when the service restarts.
5. Verify the generated **HTTPS** URL in a fresh browser session: before sign-in it must require reviewer access; enter username `reviewer` and the agreed password. Run the two-question interview with nonsensitive test text, confirm feedback arrives only after answer 2, and use **Download transcript**. Confirm that the examiner can receive the URL and credential through an approved private channel. Never put credentials into the URL.

The site accepts only the expected origin for API writes. Thirty upstream attempts per running process; no automatic API retry. This is a protective in-memory cap, not a financial or account-wide quota. Restart resets the counter and interviews. Keep one worker and one instance. A health response does not test the provider key; actually exercise the interview after deployment. No hosting or real outside traffic has been verified from this release.

References: [Render Web Services](https://render.com/docs/web-services), [Free instance limitations](https://render.com/docs/free), [Environment variables](https://render.com/docs/environment-variables).
