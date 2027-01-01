FROM node:24 AS izgradnja
WORKDIR /aldo
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-slim
LABEL hr.aldo=1
WORKDIR /aldo
ENV NODE_ENV=production TZ=Europe/Zagreb ALDO_PAKET=1 ALDO_PODACI=/podaci/podaci ALDO_ADRESA=0.0.0.0 ALDO_VRATA=4180
COPY --from=izgradnja /aldo/package.json /aldo/package-lock.json /aldo/LICENSE ./
COPY --from=izgradnja /aldo/node_modules node_modules
COPY --from=izgradnja /aldo/dist dist
COPY --from=izgradnja /aldo/dist-most dist-most
COPY --from=izgradnja /aldo/src src
RUN mkdir -p /podaci && chown node:node /podaci && chmod 700 /podaci
USER node
VOLUME /podaci
EXPOSE 4180
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=1s CMD ["node", "-e", "fetch('http://127.0.0.1:4180/api/v1/sjednica').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/namizje.ts"]
