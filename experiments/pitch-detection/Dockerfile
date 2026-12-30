FROM node:24.11.1-alpine
WORKDIR /study
COPY package.json ./
RUN corepack pnpm install --ignore-scripts
COPY study.ts ./
USER node
CMD ["node", "study.ts"]
