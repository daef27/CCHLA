FROM node:22-slim AS frontend-build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PORT=8080

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py flask_backend.py ./
COPY dados ./dados
COPY --from=frontend-build /app/dist/client ./dist/client
COPY --from=frontend-build /app/dist/src ./dist/src
COPY --from=frontend-build /app/db.sqlite3 ./db.sqlite3
COPY --from=frontend-build /app/media ./media

RUN mkdir -p media/images media/videos && chmod -R 755 /app

EXPOSE 8080

CMD ["gunicorn", "--bind", "0.0.0.0:8080", "app:app"]
