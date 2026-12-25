#!/bin/sh
# Crée la clé d'envoi du Play Store et la dépose dans les secrets GitHub du dépôt. À lancer une fois.
# Usage : scripts/cle-android.sh <dossier hors du dépôt>
# Garder ce dossier en lieu sûr : il contient la clé et son mot de passe.
set -eu
umask 077
dir=$1
mkdir -p "$dir"
if [ -e "$dir/cle.p12" ]; then
  echo "$dir/cle.p12 existe déjà, rien n'est modifié." >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
openssl rand -hex 24 > "$dir/mot-de-passe.txt"
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -subj "/CN=Belle manche" \
  -keyout "$tmp/cle.pem" -out "$tmp/certificat.pem" 2>/dev/null
openssl pkcs12 -export -name belle-manche -inkey "$tmp/cle.pem" -in "$tmp/certificat.pem" \
  -out "$dir/cle.p12" -passout "file:$dir/mot-de-passe.txt"
base64 < "$dir/cle.p12" | gh secret set ANDROID_KEYSTORE_BASE64 --repo Adouez/flip7
tr -d '\n' < "$dir/mot-de-passe.txt" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo Adouez/flip7
echo "Clé créée dans $dir, secrets déposés sur Adouez/flip7."
