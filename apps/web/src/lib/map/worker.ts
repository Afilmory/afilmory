import mapLibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

// Passed to react-map-gl's `workerUrl` prop, which calls maplibre's setWorkerUrl
// once the library has loaded. Importing maplibre-gl here would pull the whole
// library into the entry chunk.
export { mapLibreWorkerUrl }
