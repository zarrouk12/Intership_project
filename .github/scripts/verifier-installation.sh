#!/usr/bin/env bash
# Contrôle une installation Docker neuve : ce qui doit marcher, et ce qui doit être refusé.
set -euo pipefail

base=http://localhost:8080
api=$base/api/v1
password=$(openssl rand -hex 16)

echouer() { echo "ÉCHEC : $1"; exit 1; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
connexion() {
  code -X POST "$api/auth/login" -H 'X-Requested-With: medicacom' -H 'Content-Type: application/json' \
    -d "{\"email\": \"$1\", \"password\": \"$2\"}" "${@:3}"
}

for service in backend web; do
  [ "$(docker compose exec -T "$service" id -u)" != 0 ] || echouer "$service tourne en root"
done
docker compose exec -T backend sh -c 'touch /app/app/essai 2>/dev/null' && echouer "le backend peut modifier son code"

curl -fsSI "$base/projets/1" | grep -qi '^content-security-policy:' || echouer "interface ou en-têtes absents"
[ "$(code "$base/assets/absent.js")" = 404 ] || echouer "un fichier absent devrait répondre 404"
[ "$(code "$api/auth/demo-accounts")" = 404 ] || echouer "comptes de démonstration visibles"
[ "$(code "$api/openapi.json")" = 404 ] || echouer "schéma de l'API publié"
[ "$(code "$api/projects")" = 401 ] || echouer "API ouverte sans connexion"

docker compose exec -T -e BOOTSTRAP_PASSWORD="$password" backend python -m app.bootstrap \
  --organization Essai --code ESSAI --email admin@essai.example --name "Compte Essai"
[ "$(connexion admin@essai.example "$password")" = 200 ] || echouer "connexion de l'administrateur"

# L'adresse enregistrée doit être celle que nginx a vue, pas celle que le client annonce.
connexion inconnu@essai.example mauvais -H 'X-Forwarded-For: 203.0.113.7' > /dev/null
adresse=$(docker compose exec -T db psql -U medicacom -d medicacom -Atc \
  "select ip_address from login_attempt where email = 'inconnu@essai.example'")
nginx=$(docker compose exec -T web hostname -i)
case "$adresse" in
  "") echouer "échec de connexion non enregistré" ;;
  203.0.113.7) echouer "adresse du client falsifiable" ;;
  "$nginx") echouer "adresse de nginx enregistrée à la place de celle du client" ;;
esac

echo "Installation conforme."
