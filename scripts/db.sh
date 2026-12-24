#!/bin/sh
# Project-only Postgres in .postgres/ on port 5433. Usage: scripts/db.sh start|stop
set -e
cd "$(dirname "$0")/.."
BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@18/bin}"
case "$1" in
  start)
    if [ ! -d .postgres ]; then
      "$BIN/initdb" -D .postgres -U korbfrisch --auth=trust -E UTF8 --locale=C >/dev/null
      new=1
    fi
    "$BIN/pg_ctl" -D .postgres status >/dev/null || "$BIN/pg_ctl" -D .postgres -l .postgres/log -w \
      -o "-p 5433 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
    if [ -n "$new" ]; then
      for db in korbfrisch korbfrisch_test korbfrisch_e2e_test; do
        "$BIN/createdb" -h 127.0.0.1 -p 5433 -U korbfrisch "$db"
      done
    fi
    ;;
  stop) "$BIN/pg_ctl" -D .postgres stop ;;
  *) echo "Usage: scripts/db.sh start|stop"; exit 1 ;;
esac
