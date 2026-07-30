// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/clustering.py — DBSCAN + k-means clustering.
// Ported per CONVENTIONS.md — behavior matched exactly.
import { Vec3 } from "./vector.js";
import { sphericalEnvelope } from "./construct3d.js";
import { RTree } from "./rtree.js";
/** Value-key of a vector, mirroring Python `Vec.__hash__`/`__eq__` semantics. */
function keyOf(v) {
    return Array.from(v).join(",");
}
/**
 * DBSCAN clustering. https://en.wikipedia.org/wiki/DBSCAN
 *
 * @param points - list of points to cluster
 * @param radius - radius of the dense regions
 * @param minPoints - minimum number of points that needs to be within the
 *   `radius` for a point to be a core point (must be >= 2)
 * @param rtree - optional `RTree`
 * @param maxNodeSize - max node size for internally created RTree
 * @returns list of clusters, each cluster is a list of points
 */
export function dbscan(points, { radius, minPoints = 4, rtree = null, maxNodeSize = 5, }) {
    if (minPoints < 2) {
        throw new Error("min_points must be >= 2");
    }
    if (rtree === null) {
        rtree = new RTree(points, maxNodeSize);
    }
    const clusters = [];
    // point_set = set(points) — deduplicates by value (Python set semantics)
    const pointSet = new Map();
    for (const p of points) {
        pointSet.set(keyOf(p), p);
    }
    while (pointSet.size) {
        const point = popArbitrary(pointSet);
        const todo = new Map([[keyOf(point), point]]);
        const cluster = new Map([[keyOf(point), point]]);
        // the cluster has only a single entry if noise
        clusters.push(cluster);
        while (todo.size) {
            const chkPoint = popArbitrary(todo);
            const neighbors = new Map();
            for (const n of rtree.pointsInSphere(chkPoint, radius)) {
                neighbors.set(keyOf(n), n);
            }
            if (neighbors.size < minPoints) {
                continue;
            }
            cluster.set(keyOf(chkPoint), chkPoint);
            pointSet.delete(keyOf(chkPoint));
            // todo |= neighbors.intersection(point_set)
            for (const [k, v] of neighbors) {
                if (pointSet.has(k)) {
                    todo.set(k, v);
                }
            }
        }
    }
    return clusters.map((cluster) => [...cluster.values()]);
}
/**
 * K-means clustering. https://en.wikipedia.org/wiki/K-means_clustering
 *
 * @param points - list of points to cluster
 * @param k - number of clusters
 * @param maxIter - max iterations
 * @returns list of clusters, each cluster is a list of points
 */
export function kMeans(points, k, maxIter = 10) {
    // clusters: value-key of centroid -> list of points
    function classify(centroids) {
        const newClusters = new Map();
        const tree = new RTree(centroids);
        for (const point of points) {
            const [nn] = tree.nearestNeighbor(point);
            const key = keyOf(nn);
            let bucket = newClusters.get(key);
            if (bucket === undefined) {
                bucket = [];
                newClusters.set(key, bucket);
            }
            bucket.push(point);
        }
        return newClusters;
    }
    function* recenter(clusters) {
        for (const clusterPoints of clusters.values()) {
            yield Vec3.sum(clusterPoints).div(clusterPoints.length);
        }
        if (clusters.size < k) {
            // refill centroids if required
            yield* randomSample(points, k - clusters.size);
        }
    }
    function isEqualClustering(oldClusters, newClusters) {
        // Canonical multiset of clusters — faithful in effect to upstream's
        // sorted list of xor-hashed clusters, without CPython hashing.
        const hashList = (lst) => lst
            .map(keyOf)
            .sort()
            .join("|");
        const h1 = [...oldClusters.values()].map(hashList).sort();
        const h2 = [...newClusters.values()].map(hashList).sort();
        if (h1.length !== h2.length)
            return false;
        return h1.every((h, i) => h === h2[i]);
    }
    if (!(1 < k && k < points.length)) {
        throw new Error("invalid argument k: must be in range [2, len(points)-1]");
    }
    let clusters = classify(randomSample(points, k));
    for (let i = 0; i < maxIter; i++) {
        const newClusters = classify(recenter(clusters));
        if (isEqualClustering(clusters, newClusters)) {
            break;
        }
        clusters = newClusters;
    }
    return [...clusters.values()];
}
/** Returns the average point-to-point intra cluster distance. */
export function averageIntraClusterDistance(clusters) {
    const distances = [];
    for (const cluster of clusters) {
        for (let i = 0; i < cluster.length; i++) {
            for (let j = i + 1; j < cluster.length; j++) {
                distances.push(cluster[i].distance(cluster[j]));
            }
        }
    }
    return mean(distances);
}
/** Returns the average cluster radius. */
export function averageClusterRadius(clusters) {
    return mean(clusters.map((cluster) => sphericalEnvelope(cluster)[1]));
}
/** Arithmetic mean, mirroring `statistics.mean`. */
function mean(values) {
    return values.reduce((a, b) => a + b, 0) / values.length;
}
/**
 * Removes and returns an arbitrary element from a value-keyed set, mirroring
 * Python `set.pop()`.
 */
function popArbitrary(m) {
    const it = m.keys().next();
    const key = it.value;
    const value = m.get(key);
    m.delete(key);
    return value;
}
/**
 * Returns `count` distinct random elements, mirroring `random.sample`.
 *
 * PORT: upstream tests do not depend on the RNG sequence (they only check the
 * cluster count / aggregate statistics), so this uses `Math.random` rather than
 * a seeded LCG.
 */
function randomSample(population, count) {
    const pool = population.slice();
    const result = [];
    for (let i = 0; i < count; i++) {
        const j = i + Math.floor(Math.random() * (pool.length - i));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
        result.push(pool[i]);
    }
    return result;
}
