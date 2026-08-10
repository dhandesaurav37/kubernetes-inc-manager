FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY agent.py .

ENV SKYOPS_SERVER_URL="http://skyops-server:3000"
ENV SKYOPS_AGENT_TOKEN="skyops_token_default"
ENV SYNC_INTERVAL="10"

CMD ["python", "-u", "agent.py"]
