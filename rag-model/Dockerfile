FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Pre-ingest knowledge base at build time if API key is available
# RUN python ingest.py ./knowledge

EXPOSE 5000
CMD ["gunicorn", "server:app", "--bind", "0.0.0.0:5000", "--workers", "2"]
