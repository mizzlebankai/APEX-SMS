FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm install --workspace @apex-labs/sms-api --include-workspace-root

COPY apps/api apps/api
ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["npm", "run", "start", "--workspace", "@apex-labs/sms-api"]
