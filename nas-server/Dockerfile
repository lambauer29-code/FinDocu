# FinDocu-Server für die Synology (Container Manager)
FROM node:24-slim
WORKDIR /app
COPY server.mjs /app/server.mjs
COPY restore.mjs /app/restore.mjs
COPY api/ /app/api/
ENV FD_ABLAGE=/findocu FD_API=/app/api FD_PORT=8770 FD_HOST=0.0.0.0 FD_WEB=/app/web TZ=Europe/Vienna NODE_NO_WARNINGS=1
EXPOSE 8770
HEALTHCHECK --interval=60s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8770/nas/v1/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
