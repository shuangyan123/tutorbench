/* Teachometry · keeps the site's own files (typefaces, pictures, scripts) between visits.
   GitHub Pages lets a browser keep a file for ten minutes and then has it ask about each one again. The build names
   every file in a page with the first characters of its SHA-256 (?v=…, src/cli/site-cache.ts), so a file kept
   under that name can never be out of date. A page is never answered from here, so nobody reads an old one after a
   change to the site. This script takes no messages, and what it keeps it only ever got from this site.
   To take it back: publish a sw.js that calls self.registration.unregister() and caches.delete(NAME). */
/* global self, caches, fetch, crypto, URL, URLPattern, location */
"use strict";

const NAME = "teachometry", LIMIT = 400;

self.addEventListener("install", function (event) {
  self.skipWaiting();
  // where the browser can be told in advance, pages and files without a version go to the network without waking this script
  if (!event.addRoutes) return;
  const straight = function (condition) { return Promise.resolve().then(function () { return event.addRoutes({ condition: condition(), source: "network" }); }).catch(function () { /* the handler below lets them pass */ }); };
  event.waitUntil(Promise.all([
    straight(function () { return { requestMode: "navigate" }; }),
    straight(function () { return { not: { urlPattern: new URLPattern({ search: "*v=*" }) } }; })
  ]));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.open(NAME).then(async function (cache) {
    const kept = await cache.keys();
    await Promise.all(kept.slice(0, Math.max(0, kept.length - LIMIT)).map(function (old) { return cache.delete(old); }));   // the oldest first
    await self.clients.claim();
  }));
});

self.addEventListener("fetch", function (event) {
  const request = event.request, url = new URL(request.url), version = url.searchParams.get("v");
  if (request.method !== "GET" || request.mode === "navigate" || url.origin !== location.origin || !/^[0-9a-f]{10}$/.test(version || "") || request.headers.has("range")) return;
  const answer = caches.open(NAME).then(async function (cache) {
    const kept = await cache.match(request.url);
    if (kept) return { response: kept };
    const response = await fetch(request);
    return { response: response, copy: response.status === 200 ? response.clone() : null, cache: cache };
  });
  event.respondWith(answer.then(function (found) { return found.response; }));
  event.waitUntil(answer.then(async function (found) {
    if (!found.copy) return;
    // just after a change to the site a server on the way may still hand out the file as it was: that one is not kept
    const hash = await crypto.subtle.digest("SHA-256", await found.copy.clone().arrayBuffer());
    const hex = Array.from(new Uint8Array(hash).slice(0, 5), function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
    if (hex !== version) return;
    await found.cache.delete(request.url, { ignoreSearch: true });   // the version before this one
    await found.cache.put(request.url, found.copy);
  }).catch(function () { /* a full disk or a lost connection: the page has its answer all the same */ }));
});
