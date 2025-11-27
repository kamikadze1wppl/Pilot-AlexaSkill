#!/usr/bin/env bash
#
# firetv-control.sh — simple shell script to send ADB key events to a Fire TV device.
#
# This script provides a convenient way to control your Fire TV from the command
# line or from your custom Alexa skill.  It expects the Fire TV to have ADB
# debugging enabled and accessible over your local network.  The ``FIRETV_IP``
# environment variable should contain the IP address of your Fire TV.  You can
# find this by navigating on the Fire TV: Settings → My Fire TV → About →
# Network.
#
# Usage:
#   FIRETV_IP=192.168.1.42 ./firetv-control.sh play
#
# Available commands:
#   play         — start playback
#   pause        — pause playback
#   stop         — stop playback
#   next         — skip to the next item
#   previous     — return to the previous item
#   volume-up    — increase volume
#   volume-down  — decrease volume
#   launch-netflix — launch the Netflix app
#   launch-cda   — launch the CDA app
#   launch-television — launch the telewizja (GonetTV) app
#
# Author: Alexa skill example
set -euo pipefail

# Determine Fire TV IP.  Default to 127.0.0.1 if not provided.
FIRETV_IP="${FIRETV_IP:-127.0.0.1}"
ADB_BIN="${ADB_BIN:-adb}"

# Ensure adb is available.
command -v "$ADB_BIN" >/dev/null 2>&1 || {
  echo "Error: adb not found. Install the Android Platform Tools and ensure \$ADB_BIN is in your PATH." >&2
  exit 1
}

# Connect to the Fire TV.  Ignore errors if already connected.
if ! "$ADB_BIN" devices | grep -q "$FIRETV_IP"; then
  "$ADB_BIN" connect "$FIRETV_IP" >/dev/null || {
    echo "Failed to connect to Fire TV at $FIRETV_IP" >&2
    exit 1
  }
fi

# Function to send a key event via adb.
send_key() {
  local keycode="$1"
  "$ADB_BIN" shell input keyevent "$keycode"
}

# Function to launch an application by package name using monkey.  This sends a
# single event to the specified package, causing it to start the main launcher
# activity.  You can override the package names via environment variables
# defined below.
send_launch() {
  local package="$1"
  # Use monkey to start the launcher activity quietly
  "$ADB_BIN" shell monkey -p "$package" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
}

# Default package names for supported applications.  Override these
# environment variables to customize which package is launched.  The
# package names here are typical for Fire TV devices: Netflix uses
# com.netflix.ninja, CDA uses pl.cda, and telewizja (GonetTV) uses
# com.gonettv.gonettviptvbox.  If your device uses different package
# identifiers, set NETFLIX_PACKAGE, CDA_PACKAGE or TELEVISION_PACKAGE
# before invoking this script.
NETFLIX_PACKAGE="${NETFLIX_PACKAGE:-com.netflix.ninja}"
CDA_PACKAGE="${CDA_PACKAGE:-pl.cda}"
TELEVISION_PACKAGE="${TELEVISION_PACKAGE:-com.gonettv.gonettviptvbox}"

case "${1:-}" in
  play)
    send_key KEYCODE_MEDIA_PLAY
    ;;
  pause)
    send_key KEYCODE_MEDIA_PAUSE
    ;;
  stop)
    send_key KEYCODE_MEDIA_STOP
    ;;
  next)
    send_key KEYCODE_MEDIA_NEXT
    ;;
  previous)
    send_key KEYCODE_MEDIA_PREVIOUS
    ;;
  volume-up)
    send_key KEYCODE_VOLUME_UP
    ;;
  volume-down)
    send_key KEYCODE_VOLUME_DOWN
    ;;
  launch-netflix)
    send_launch "$NETFLIX_PACKAGE"
    ;;
  launch-cda)
    send_launch "$CDA_PACKAGE"
    ;;
  launch-television)
    send_launch "$TELEVISION_PACKAGE"
    ;;
  *)
    echo "Usage: $0 {play|pause|stop|next|previous|volume-up|volume-down|launch-netflix|launch-cda|launch-television}" >&2
    exit 1
    ;;
esac