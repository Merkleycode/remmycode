#!/usr/bin/env bash
set -euo pipefail

source_url() { echo "https://raw.githubusercontent.com/Merkleycode/$1/claude/practical-galileo-foza7q/index.html"; }
DIR="$HOME/location-app"
mkdir -p "$DIR/public"
cd "$DIR"

echo "Installing the Firebase CLI (about a minute)..."
npm install --prefix "$DIR/.tools" --no-audit --no-fund --loglevel=error --omit=optional --ignore-scripts firebase-tools@13
firebase="$DIR/.tools/node_modules/.bin/firebase"

"$firebase" login --no-localhost
project=$("$firebase" projects:list --json | node -e '
const { result } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const matches = result.filter((p) => /remmycode/i.test(p.projectId + " " + p.displayName));
if (matches.length === 1) console.log(matches[0].projectId);
')
if [ -z "$project" ]; then
  "$firebase" projects:list
  read -rp "Project ID (from the list above): " project
fi
echo "Using Firebase project: $project"
[ -n "${MAPS_KEY:-}" ] || read -rp "Google Maps API key: " MAPS_KEY
export MAPS_KEY

"$firebase" apps:sdkconfig WEB --project "$project" --json > sdkconfig.json || {
  cat sdkconfig.json
  echo "Could not read the config. The project needs exactly one web app."
  exit 1
}
DATABASE_URL=$("$firebase" database:instances:list --project "$project" --json 2>/dev/null | node -e '
const { result } = JSON.parse(require("fs").readFileSync(0, "utf8"));
if (result.length === 1) console.log(result[0].databaseUrl);
' 2>/dev/null) || DATABASE_URL=""
if [ -z "$DATABASE_URL" ] && ! grep -q '"databaseURL"' sdkconfig.json; then
  read -rp "Realtime Database URL: " DATABASE_URL
fi
export DATABASE_URL
curl -fsSL "$(source_url remmycode)" -o template.html 2>/dev/null || curl -fsSL "$(source_url reemycode)" -o template.html

node - <<'JS'
const fs = require("fs");
const config = JSON.parse(fs.readFileSync("sdkconfig.json", "utf8")).result.sdkConfig;
config.databaseURL = config.databaseURL || process.env.DATABASE_URL.trim();
const mapsKey = process.env.MAPS_KEY.trim();
const keys = ["apiKey", "authDomain", "databaseURL", "projectId", "storageBucket", "messagingSenderId", "appId"];
const missing = keys.filter((key) => !config[key] && key !== "storageBucket");
if (!mapsKey) missing.push("Google Maps API key");
if (missing.length) {
  console.error("Stopped, nothing deployed. Missing: " + missing.join(", "));
  process.exit(1);
}
let html = fs.readFileSync("template.html", "utf8");
for (const key of keys) {
  html = html.replace(new RegExp(`(\\b${key}: )"YOUR_[A-Z_]+"`), (_, name) => name + JSON.stringify(config[key] || ""));
}
html = html.replace('"YOUR_GOOGLE_MAPS_API_KEY"', () => JSON.stringify(mapsKey));
if (html.includes("YOUR_")) {
  console.error("Stopped, nothing deployed. A placeholder was not filled in.");
  process.exit(1);
}
fs.writeFileSync("public/index.html", html);
JS

echo '{ "hosting": { "public": "public" } }' > firebase.json
"$firebase" deploy --only hosting --project "$project"
