#!/usr/bin/env bash
# Полный набор перед выпуском: действия, меню, подсказки на двух размерах, старые сохранения, три города автоматом до ворот, готовая сборка.
#   npm run all                 всё, две-пять минут по очереди
#   npm run all -- подсказки    только те, в чьём имени есть это слово
# Итог каждой проверки лежит в .shots/all, снимки в .shots. На экран выходит только беда и счёт.
cd "$(dirname "$0")/.." || exit 1
H=/srv/projects/city-builder/tools/heavy; out=.shots/all; export out
if [ -z "${PART:-}" ]; then
  rm -rf "$out"; mkdir -p "$out"
  WHO=all $H node tools/shot.ts --size 1366x768 --wait 0 >"$out/сборка.txt" 2>&1 || { cat "$out/сборка.txt"; exit 1; }
  # Две половины встают в очередь отдельно: есть два места, идут вместе. Внутри половины четыре проверки рядом.
  PART=1 $H bash tools/all.sh "$@" & PART=2 $H bash tools/all.sh "$@" & wait
  sort "$out/итог.txt"; echo "да: $(cat "$out"/*.txt | grep -c '^да ')"; grep -H -A4 '^НЕТ\|Замечания\|rror\|ВЫШЛА' "$out"/*.txt | cut -c1-300; ! grep -q '^НЕТ\|код [^0]' "$out"/*.txt; exit
fi
one() { # имя | размер | адрес | сценарий | переменные
  IFS='|' read -r name size query steps vars <<<"$1"; start=$SECONDS
  export WHO="all-$name"; ln -sfn dist-all ".shots/dist-$WHO"
  if [ "$steps" = release ]; then rm -f ".shots/dist-$WHO"; timeout 170 node tools/steps/release.ts; else timeout 230 env $vars node tools/shot.ts --skip-build --size "$size" --query "$query" --steps "tools/steps/$steps.ts"; fi >"$out/$name.txt" 2>&1
  code=$?; rm -rf ".shots/dist-$WHO"; echo "$name: код $code, $((SECONDS - start)) с" >>"$out/итог.txt"
}
export -f one
S=1366x768; B=1920x1080; two="?rush=14&seed=7&run=2"
grep "^$PART" <<LIST | cut -d'|' -f2- | grep -- "${1:-}" | xargs -d '\n' -P 4 -I{} bash -c 'one "$1"' _ {}
1|город-3|$S|?rush=14&seed=1&run=3|saves|OUT=.shots/all/saves-3
1|город-1-2|$S|?rush=14&seed=1|saves|OUT=.shots/all/saves-1-2
1|подсказки-1-$S|$S|?rush=14&seed=7|hints|ONLY=1.1,1.2,1.3,1.4 TURNS=3
1|подсказки-1-$B|$B|?rush=14&seed=7|hints|ONLY=1.1,1.2,1.3,1.4 TURNS=3
2|подсказки-2-$S|$S|?rush=14&seed=7|hints|ONLY=2.1,2.2,2.3,3.1,3.2 TURNS=3
2|подсказки-2-$B|$B|?rush=14&seed=7|hints|ONLY=2.1,2.2,2.3,3.1,3.2 TURNS=3
1|действия-1|$S|$two|check|CASE=undo,drag,keys
1|действия-2|$S|$two|check|CASE=gift,double,speed
1|действия-3|$S|$two|check|CASE=reload
1|действия-4|$S|$two&round=3|check|CASE=replay
1|меню-1|$B|?rush=4&run=1|menus|CASE=first
2|меню-2|$S|?rush=4&seed=7&run=2|menus|CASE=round,camp
2|меню-3|$S|?rush=4&seed=7&run=2&round=3|menus|CASE=city
2|меню-4|$S|?rush=4&seed=7&run=3|menus|CASE=fresh
2|меню-5|$B|?rush=6&seed=7&run=2&round=4|menus|CASE=lost
2|сохранения-1|$S|?rush=14|saves|IN=tests/saves/c334755 ONLY=1
2|сохранения-2|$S|?rush=14|saves|IN=tests/saves/c334755 ONLY=2
2|выпуск|$S||release|
LIST
