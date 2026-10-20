# Servicio de copias de seguridad de XyonWork (ver xyon-backup.sh y docs/compliance/06-backup-dr.md)
FROM alpine:3.20

# postgresql15-client = misma versión mayor que el servidor (postgres:15-alpine)
RUN apk add --no-cache postgresql15-client restic curl ca-certificates tzdata

COPY xyon-backup.sh /usr/local/bin/xyon-backup
RUN chmod 0755 /usr/local/bin/xyon-backup \
    # 1000 = usuario "node" de la app: puede leer los ficheros privados (0600) sin ser root
    && mkdir -p /backups/restic /backups/cache /control \
    && chown -R 1000:1000 /backups /control

USER 1000:1000
ENV HOME=/tmp TZ=Europe/Madrid
ENTRYPOINT ["xyon-backup"]
CMD ["loop"]
