#!/usr/bin/env bash
# Публикует игру на GitHub Pages общим скриптом. Наружу идёт только готовая сборка: в истории исходников стоит личная почта.
#   npm run deploy            последний коммит
#   npm run deploy -- <коммит>
exec /srv/projects/city-builder/tools/publish "$(basename "$(git rev-parse --show-toplevel)")" "$@"
