ARG VERSION=0.0.0
FROM --platform=$BUILDPLATFORM node:24 AS uibuilder
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable pnpm && corepack install -g pnpm@latest-9

WORKDIR /src
#COPY ui/package.json ui/pnpm-lock.yaml /src
#RUN pnpm fetch 

COPY ui .
RUN pnpm install
# Version shown in the web interface: commit and date of the build source
COPY .git /tmp/repo.git
RUN APP_VERSION="$(git --git-dir=/tmp/repo.git log -1 --format='%h · %cs' 2>/dev/null || echo dev)" pnpm build

FROM golang:bookworm AS gobuilder
ARG VERSION
WORKDIR /src
COPY . .
COPY --from=uibuilder /src/dist ./ui/dist
#RUN apk add git
RUN V="${VERSION}"; [ "$V" = "0.0.0" ] && V="$(git describe --tags --always 2>/dev/null || echo 0.0.0)"; \
    go generate ./... && CGO_ENABLED=0 go build -ldflags "-s -w -X main.version=${V}" -o rmfakecloud-docker ./cmd/rmfakecloud/

FROM scratch
EXPOSE 3000
ADD ./docker/rootfs.tar /
COPY --from=gobuilder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=gobuilder /src/rmfakecloud-docker /
ENTRYPOINT ["/rmfakecloud-docker"]
