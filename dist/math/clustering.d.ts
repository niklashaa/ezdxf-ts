import { Vec2, Vec3 } from "./vector.js";
import { RTree } from "./rtree.js";
type AnyVec = Vec2 | Vec3;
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
export declare function dbscan(points: AnyVec[], { radius, minPoints, rtree, maxNodeSize, }: {
    radius: number;
    minPoints?: number;
    rtree?: RTree | null;
    maxNodeSize?: number;
}): AnyVec[][];
/**
 * K-means clustering. https://en.wikipedia.org/wiki/K-means_clustering
 *
 * @param points - list of points to cluster
 * @param k - number of clusters
 * @param maxIter - max iterations
 * @returns list of clusters, each cluster is a list of points
 */
export declare function kMeans(points: AnyVec[], k: number, maxIter?: number): AnyVec[][];
/** Returns the average point-to-point intra cluster distance. */
export declare function averageIntraClusterDistance(clusters: AnyVec[][]): number;
/** Returns the average cluster radius. */
export declare function averageClusterRadius(clusters: AnyVec[][]): number;
export {};
