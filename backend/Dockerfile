FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Run as an unprivileged user; data dirs are pre-created so named volumes inherit the owner.
RUN useradd --create-home --uid 10001 app && mkdir -p /data/uploads /data/kyc && chown -R app:app /data
COPY --chown=app:app . .
USER app
EXPOSE 8000
CMD ["./start.sh"]
