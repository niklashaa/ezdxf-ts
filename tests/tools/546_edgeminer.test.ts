// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_05_tools/test_546_edgeminer.py
import { describe, it, expect } from "vitest";
import * as em from "../../src/edgeminer.js";
import { Vec3, RTree } from "../../src/math/index.js";

// ---------------------------------------------------------------------------
// helpers (module-level in upstream)
// ---------------------------------------------------------------------------

function collect(chain: readonly em.Edge[]): string {
  return chain.map((e) => e.payload as string).join(",");
}

function orderedEdges(
  edges: readonly em.Edge[],
  reverse = false,
): em.Edge[] {
  const edgeDict = new Map<number, em.Edge>();
  for (const e of edges) edgeDict.set(e.id, e);
  return em.loopKey(edges, reverse).map((eid) => edgeDict.get(eid)!);
}

function collectOrdered(chain: readonly em.Edge[]): string {
  if (chain.length === 0) {
    return "";
  } else if (chain.length === 1) {
    return chain[0]!.payload as string;
  }
  return orderedEdges(chain)
    .map((e) => e.payload as string)
    .join(",");
}

describe("TestBasicRequirements", () => {
  // PORT: parametrized over [Vec3, em._Vertex]; `_Vertex` is a module-internal
  // subclass and not exported, so only the Vec3 case is exercised here.
  const abc = (): [Vec3, Vec3, Vec3] => [
    new Vec3([1, 2, 3]),
    new Vec3([1, 2, 3]),
    new Vec3([1, 2, 3]),
  ];

  // PORT: relies on CPython `hash()` / `is` identity semantics of Vec3.
  it.skip("test_vec3_requirements (relies on Python __hash__/identity)", () => {});

  it("test_rtree_requirements", () => {
    const [a, b, c] = abc();
    const rt = new RTree([a, b, c]);
    expect(rt.length).toBe(3); // expected multiple entries for the same location
    const result = [...rt.pointsInSphere(new Vec3(1, 2, 3), 0.1)];
    expect(result.length).toBe(3);
    // expected the identical instances
    expect(new Set(result)).toEqual(new Set([a, b, c]));
  });
});

describe("TestEdge", () => {
  it("test_init", () => {
    const edge = em.makeEdge([0, 0], [1, 0]);
    expect(edge.start.isclose(new Vec3(0, 0))).toBe(true);
    expect(edge.end.isclose(new Vec3(1, 0))).toBe(true);
    expect(edge.length).toBe(1.0);
    expect(edge.isReverse).toBe(false);
    expect(edge.payload).toBe(null);
  });

  it("test_edge_is_immutable", () => {
    const edge = em.makeEdge([0, 0], [1, 0]);
    expect(() => {
      (edge as unknown as { id: number }).id = 0;
    }).toThrow();
  });

  it("test_identity", () => {
    const edge0 = em.makeEdge([0, 0], [1, 0]);
    const edge1 = em.makeEdge([0, 0], [1, 0]);
    expect(edge0.isEqual(edge0)).toBe(true);
    // each edge should have an unique identity
    expect(edge0.isEqual(edge1)).toBe(false);
    // reversed copies represent the same edge
    expect(edge0.isEqual(edge0.reversed())).toBe(true);
  });

  it("test_reversed_copy", () => {
    const edge = em.makeEdge([0, 0], [1, 0]);
    const clone = edge.reversed();
    expect(edge.isEqual(clone)).toBe(true);
    expect(edge.id).toBe(clone.id);
    expect(edge.start.isclose(clone.end)).toBe(true);
    expect(edge.end.isclose(clone.start)).toBe(true);
    expect(edge.length).toBe(clone.length);
    expect(edge.isReverse).toBe(!clone.isReverse);
    expect(edge.payload).toBe(clone.payload);
  });

  it("test_edge_can_be_used_in_sets", () => {
    const A = em.makeEdge([0, 0], [1, 0]);
    const B = em.makeEdge([1, 0], [1, 1]);
    const C = em.makeEdge([1, 1], [0, 1]);

    const s1 = new em.EdgeSet([A, B]);
    const s2 = new em.EdgeSet([C, B]);
    const result = s1.intersection(s2);
    expect(result.size).toBe(1);
    expect(result.has(B)).toBe(true);
  });
});

// SimpleLoops fixture
//   0   1   2
// 1 +-C-+-G-+
//   |   |   |
//   D   B   F
//   |   |   |
// 0 +-A-+-E-+
function simpleLoopEdges(): {
  A: em.Edge;
  B: em.Edge;
  C: em.Edge;
  D: em.Edge;
  E: em.Edge;
  F: em.Edge;
  G: em.Edge;
} {
  return {
    A: em.makeEdge([0, 0], [1, 0], 0.5, "A"),
    B: em.makeEdge([1, 0], [1, 1], -1, "B"),
    C: em.makeEdge([1, 1], [0, 1], -1, "C"),
    D: em.makeEdge([0, 1], [0, 0], -1, "D"),
    E: em.makeEdge([1, 0], [2, 0], -1, "E"),
    F: em.makeEdge([2, 0], [2, 1], -1, "F"),
    G: em.makeEdge([2, 1], [1, 1], -1, "G"),
  };
}

describe("TestEdgeDeposit", () => {
  const { A, B, C, D, E, F, G } = simpleLoopEdges();
  const edges = (): em.Edge[] => [A, B, C, D, E, F, G];

  it("test_get_degree_of_vertex", () => {
    const deposit = new em.Deposit(edges());
    expect(deposit.degree([0, 0])).toBe(2);
    expect(deposit.degree([1, 0])).toBe(3);
    expect(deposit.degree([-1, -1])).toBe(0); // not in deposit
  });

  it("test_get_degree_of_vertices", () => {
    const deposit = new em.Deposit(edges());
    expect(deposit.degrees([[0, 0], [1, 0], [-1, -1]])).toEqual([2, 3, 0]);
    expect(deposit.degrees([])).toEqual([]);
  });

  it("test_degree_counter", () => {
    const deposit = new em.Deposit(edges());
    const counter = deposit.degreeCounter();
    expect(counter.get(1)).toBe(0);
    expect(counter.get(2)).toBe(4);
    expect(counter.get(3)).toBe(2);
    expect(deposit.maxDegree).toBe(3);
  });

  it("test_unique_vertices", () => {
    const deposit = new em.Deposit(edges());
    expect(deposit.uniqueVertices().size).toBe(6);
  });

  it("test_find_edges_linked_to_vertex_A_D", () => {
    const deposit = new em.Deposit([A, B, C, D]);
    const linked = deposit.edgesLinkedTo(A.start);
    const ids = new Set(linked.map((e) => e.id));
    expect(ids.size).toBe(2);
    expect(ids.has(A.id)).toBe(true);
    expect(ids.has(D.id)).toBe(true);
  });

  it("test_find_edges_linked_to_vertex_A_G", () => {
    const deposit = new em.Deposit(edges());
    const linkedEdges = deposit.edgesLinkedTo(B.end);
    const ids = new Set(linkedEdges.map((e) => e.id));
    expect(ids.size).toBe(3);
    expect(ids.has(B.id)).toBe(true);
    expect(ids.has(C.id)).toBe(true);
    expect(ids.has(G.id)).toBe(true);
  });

  it("test_find_nearest_edge", () => {
    const deposit = new em.Deposit([A, B, C, D]);
    const edge = deposit.findNearestEdge([0.5, 0.6]);
    expect(edge).toBe(C);
  });

  it("test_build_network_A_D", () => {
    const deposit = new em.Deposit([A, B, C, D]);
    // network of all edges connected directly or indirectly to A
    const network = deposit.findNetwork(A);
    expect(network.size).toBe(4);
    expect(network.has(B)).toBe(true);
    expect(network.has(C)).toBe(true);
    expect(network.has(D)).toBe(true);
  });

  it("test_solitary_edge_is_a_network", () => {
    const deposit = new em.Deposit([A, C]);
    const network = deposit.findNetwork(A);
    expect(network.size).toBe(0);
  });

  it("test_build_network_A_G", () => {
    const deposit = new em.Deposit(edges());
    // network of all edges connected directly or indirectly to B
    const network = deposit.findNetwork(B);
    expect(network.size).toBe(7);
  });

  it("test_build_all_networks", () => {
    const deposit = new em.Deposit(edges());
    expect(deposit.findAllNetworks().length).toBe(1);
  });

  it("test_build_all_disconnected_networks", () => {
    //   0   1   2   3
    // 1 +-C-+   +-G-+
    //   |   |   |   |
    //   D   B   H   F
    //   |   |   |   |
    // 0 +-A-+   +-E-+
    const E2 = em.makeEdge([2, 0], [3, 0], -1, "E");
    const F2 = em.makeEdge([3, 0], [3, 1], -1, "F");
    const G2 = em.makeEdge([3, 1], [2, 1], -1, "G");
    const H2 = em.makeEdge([2, 1], [2, 0], -1, "H");

    const deposit = new em.Deposit([A, B, C, D, E2, F2, G2, H2]);
    expect(deposit.findAllNetworks().length).toBe(2);
  });

  it("test_build_all_networks_solitary_edges", () => {
    const deposit = new em.Deposit([A, C, F]);
    // a single edge is not a network
    expect(deposit.findAllNetworks().length).toBe(0);
  });

  it("test_find_loose_ends", () => {
    const deposit = new em.Deposit([A, E, B, C, G]);
    const leafs = [...deposit.findLeafs()];
    expect(leafs.length).toBe(4);
    expect(leafs.some((e) => e.isEqual(B))).toBe(false);
  });

  it("test_single_edge_is_a_loose_ends", () => {
    const deposit = new em.Deposit([A]);
    const leafs = [...deposit.findLeafs()];
    expect(leafs.length).toBe(1);
  });

  it("test_loops_do_not_have_loose_ends", () => {
    const deposit = new em.Deposit([A, B, C, D]);
    const leafs = [...deposit.findLeafs()];
    expect(leafs.length).toBe(0);
  });
});

describe("TestLoop", () => {
  // +-C-+
  // |   |
  // D   B
  // |   |
  // +-A-+
  const A = em.makeEdge([0, 0], [1, 0]);
  const B = em.makeEdge([1, 0], [1, 1]);
  const C = em.makeEdge([1, 1], [0, 1]);

  it("test_loop_key", () => {
    const loop1 = [A, B, C];
    const loop2 = [B, C, A]; // rotated edges, same loop
    expect(em.loopKey(loop1)).toEqual(em.loopKey(loop2));
  });
});

describe("TestFindSequential", () => {
  //   0   1   2
  // 1 +-E-+-D-+
  //   |       |
  //   F       C
  //   |       |
  // 0 +-A-+-B-+
  const A = em.makeEdge([0, 0], [1, 0], -1, "A");
  const B = em.makeEdge([1, 0], [2, 0], -1, "B");
  const C = em.makeEdge([2, 0], [2, 1], -1, "C");
  const D = em.makeEdge([2, 1], [1, 1], -1, "D");
  const E = em.makeEdge([1, 1], [0, 1], -1, "E");
  const F = em.makeEdge([0, 1], [0, 0], -1, "F");

  it("test_is_forward_connected", () => {
    expect(em.isForwardConnected(A, B)).toBe(true);
    expect(em.isForwardConnected(A, F)).toBe(false);
  });

  it("test_find_sequential", () => {
    const edges = [A, B, C, D, E, F];
    const result = em.findSequentialChain(edges);
    expect(result.length).toBe(6);
    expect(result[0]).toBe(A);
    expect(result[result.length - 1]).toBe(F);
  });
});

describe("TestLoopFinderSimple", () => {
  const { A, B, C, D, E, F, G } = simpleLoopEdges();
  const netAD = (): em.Deposit => new em.Deposit([A, B, C, D]);
  const netAG = (): em.Deposit => new em.Deposit([A, B, C, D, E, F, G]);

  it("test_find_any_loop", () => {
    const finder = new em.LoopFinder(netAG());
    const loop = finder.findAnyLoop(A);
    expect(loop.length).toBeGreaterThan(3);
  });

  it("test_loop_A_B_C_D", () => {
    const finder = new em.LoopFinder(netAD());
    finder.search(A);
    const solutions = [...finder];
    expect(solutions.length).toBe(1);
    expect(collectOrdered(solutions[0]!)).toBe("A,B,C,D");
  });

  it("test_loop_D_A_B_C", () => {
    const finder = new em.LoopFinder(netAD());
    finder.search(D);
    const solutions = [...finder];
    expect(solutions.length).toBe(1);
    expect(collectOrdered(solutions[0]!)).toBe("A,B,C,D");
  });

  it("test_loop_A_to_D_unique_solutions", () => {
    const finder = new em.LoopFinder(netAD());
    finder.search(A);
    // rotated edges, same loop
    finder.search(D);
    const solutions = [...finder];
    expect(solutions.length).toBe(1);
  });

  it("test_loops_A_to_G", () => {
    const finder = new em.LoopFinder(netAG(), 10);
    finder.search(A);
    const solutions = [...finder];
    expect(solutions.length).toBe(2);
    const expected = new Set(["A,B,C,D", "A,E,F,G,C,D"]);
    expect(expected.has(collectOrdered(solutions[0]!))).toBe(true);
    expect(expected.has(collectOrdered(solutions[1]!))).toBe(true);
  });
});

function simpleLoops(): em.Deposit {
  const { A, B, C, D, E, F, G } = simpleLoopEdges();
  return new em.Deposit([A, B, C, D, E, F, G]);
}

function complexLoops(): em.Edge[] {
  //   0   1   2   3
  // 1 +-C-+-I-+-G-+
  //   |   |   |   |
  //   D   B   H   F
  //   |   |   |   |
  // 0 +-A-+-J-+-E-+
  return [
    em.makeEdge([0, 0], [1, 0], -1, "A"),
    em.makeEdge([1, 0], [1, 1], -1, "B"),
    em.makeEdge([1, 1], [0, 1], -1, "C"),
    em.makeEdge([0, 1], [0, 0], -1, "D"),
    em.makeEdge([2, 0], [3, 0], -1, "E"),
    em.makeEdge([3, 0], [3, 1], -1, "F"),
    em.makeEdge([3, 1], [2, 1], -1, "G"),
    em.makeEdge([2, 1], [2, 0], -1, "H"),
    em.makeEdge([1, 1], [2, 1], -1, "I"),
    em.makeEdge([1, 0], [2, 0], -1, "J"),
  ];
}

it("test_find_all_sequential", () => {
  const edges = complexLoops();
  const result = [...em.findAllSequentialChains(edges)];

  expect(result.length).toBe(4);
  expect(collectOrdered(result[0]!)).toBe("A,B,C,D");
  expect(collectOrdered(result[1]!)).toBe("E,F,G,H");
  expect(collectOrdered(result[2]!)).toBe("I");
  expect(collectOrdered(result[3]!)).toBe("J");
});

function grid(): em.Edge[] {
  //   0   1   2
  // 2 +-F-+-E-+
  //   G   J   D
  // 1 +-K-+-L-+
  //   H   I   C
  // 0 +-A-+-B-+
  return [
    em.makeEdge([0, 0], [1, 0], -1, "A"),
    em.makeEdge([1, 0], [2, 0], -1, "B"),
    em.makeEdge([2, 0], [2, 1], -1, "C"),
    em.makeEdge([2, 1], [2, 2], -1, "D"),
    em.makeEdge([2, 2], [1, 2], -1, "E"),
    em.makeEdge([1, 2], [0, 2], -1, "F"),
    em.makeEdge([0, 2], [0, 1], -1, "G"),
    em.makeEdge([0, 1], [0, 0], -1, "H"),
    em.makeEdge([1, 0], [1, 1], -1, "I"),
    em.makeEdge([1, 1], [1, 2], -1, "J"),
    em.makeEdge([0, 1], [1, 1], -1, "K"),
    em.makeEdge([1, 1], [2, 1], -1, "L"),
  ];
}

it("test_find_all_complex_loops", () => {
  const edges = grid();
  const result = em.findAllLoops(new em.Deposit(edges));
  expect(result.length).toBe(13);

  const uniqueLoops = [...em.uniqueChains(result)];
  expect(uniqueLoops.length).toBe(13);
});

describe("TestAPIFunction", () => {
  it("test_find_all_loop", () => {
    const solutions = em.findAllLoops(simpleLoops());
    expect(solutions.length).toBe(3);
    const solutionStrings = new Set(solutions.map((s) => collectOrdered(s)));
    const validSolutions = new Set([
      "A,B,C,D", // forward
      "A,D,C,B", // reverse
      "B,E,F,G", // forward
      "B,G,F,E", // reverse
      "A,E,F,G,C,D", // forward
      "A,D,C,G,F,E", // reverse
    ]);
    const intersection = [...solutionStrings].filter((s) =>
      validSolutions.has(s),
    );
    expect(intersection.length).toBe(3);
  });

  it("test_find_first_loop", () => {
    const solution = em.findLoop(simpleLoops());
    expect(solution.length).toBeGreaterThanOrEqual(4); // any loop is valid
  });

  it("test_find_shortest_loop", () => {
    const solution = em.shortestChain(em.findAllLoops(simpleLoops()));
    expect(solution.length).toBe(4);
    expect(collectOrdered(solution)).toBe("A,B,C,D");
  });

  it("test_find_longest_loop", () => {
    const solution = em.longestChain(em.findAllLoops(simpleLoops()));
    expect(solution.length).toBe(6);
    expect(collectOrdered(solution)).toBe("A,E,F,G,C,D");
  });
});

describe("TestFindAllDisconnectedLoops", () => {
  //   0   1   2   3
  // 1 +-C-+   +-G-+
  //   |   |   |   |
  //   D   B   H   F
  //   |   |   |   |
  // 0 +-A-+   +-E-+
  const A = em.makeEdge([0, 0], [1, 0], -1, "A");
  const B = em.makeEdge([1, 0], [1, 1], -1, "B");
  const C = em.makeEdge([1, 1], [0, 1], -1, "C");
  const D = em.makeEdge([0, 1], [0, 0], -1, "D");
  const E = em.makeEdge([2, 0], [3, 0], -1, "E");
  const F = em.makeEdge([3, 0], [3, 1], -1, "F");
  const G = em.makeEdge([3, 1], [2, 1], -1, "G");
  const H = em.makeEdge([2, 1], [2, 0], -1, "H");

  it("test_find_all_loops", () => {
    const solutions = em.findAllLoops(
      new em.Deposit([A, B, C, D, E, F, G, H]),
    );
    expect(solutions.length).toBe(2);
    const solutionStrings = solutions.map((s) => collectOrdered(s));
    expect(solutionStrings).toContain("A,B,C,D");
    expect(solutionStrings).toContain("E,F,G,H");
  });

  it("test_find_all_shuffled_loops", () => {
    const solutions = em.findAllLoops(
      new em.Deposit([H, B, F, D, E, C, G, A]),
    );
    expect(solutions.length).toBe(2);
    const solutionStrings = solutions.map((s) => collectOrdered(s));
    expect(solutionStrings).toContain("A,B,C,D");
    expect(solutionStrings).toContain("E,F,G,H");
  });
});

describe("TestChainFinder", () => {
  //    0   1   2   3   4   5
  //  2         G
  //  1         F
  //  0 +-A-+-B-+-C-+-D-+-E-+
  // -1         I
  // -2         J
  const A = em.makeEdge([0, 0], [1, 0], -1, "A");
  const B = em.makeEdge([1, 0], [2, 0], -1, "B");
  const C = em.makeEdge([2, 0], [3, 0], -1, "C");
  const D = em.makeEdge([3, 0], [4, 0], -1, "D");
  const E = em.makeEdge([4, 0], [5, 0], -1, "E");
  const F = em.makeEdge([2, 0], [2, 1], -1, "F");
  const G = em.makeEdge([2, 1], [2, 2], -1, "G");
  const I = em.makeEdge([2, 0], [2, -1], -1, "I");
  const J = em.makeEdge([2, -1], [2, -2], -1, "J");

  it("test_find_simple_chain", () => {
    const edges = [A, B, C, D, E];
    const deposit = new em.Deposit(edges);
    for (const edge of edges) {
      const result = em.findSimpleChain(deposit, edge);
      expect(collectOrdered(result)).toBe("A,B,C,D,E");
    }
  });

  it("test_find_all_simple_chains", () => {
    const edges = [A, B, C, D, E, F, G, I, J];
    const result = em.findAllSimpleChains(new em.Deposit(edges));
    expect(result.length).toBe(4);
  });

  it("test_closed_loop", () => {
    // 1 +-C-+
    //   |   |
    //   D   B
    //   |   |
    // 0 +-A-+
    const A2 = em.makeEdge([0, 0], [1, 0], -1, "A");
    const B2 = em.makeEdge([1, 0], [1, 1], -1, "B");
    const C2 = em.makeEdge([1, 1], [0, 1], -1, "C");
    const D2 = em.makeEdge([0, 1], [0, 0], -1, "D");
    const deposit = new em.Deposit([A2, B2, C2, D2]);
    for (const edge of [A2, B2, C2, D2]) {
      const result = em.findSimpleChain(deposit, edge);
      expect(collectOrdered(result)).toBe("A,B,C,D");
    }
  });
});

describe("TestWrappingChains", () => {
  //    0   1   2   3   4   5
  //  0 +-A-+-B-+-C-+-D-+-E-+
  const A = em.makeEdge([0, 0], [1, 0], -1, "A");
  const B = em.makeEdge([1, 0], [2, 0], -1, "B");
  const C = em.makeEdge([2, 0], [3, 0], -1, "C");
  const D = em.makeEdge([3, 0], [4, 0], -1, "D");
  const E = em.makeEdge([4, 0], [5, 0], -1, "E");
  const edges = (): em.Edge[] => [A, B, C, D, E];

  it("test_wrap_chain", () => {
    const wrappedChain = em.wrapSimpleChain(edges());
    const wrapper = wrappedChain.payload;
    expect(wrapper).toBeInstanceOf(em.EdgeWrapper);
    expect((wrapper as em.EdgeWrapper).edges).toEqual(edges());
  });

  it("test_is_wrapped_chain", () => {
    const wrappedChain = em.wrapSimpleChain(edges());
    expect(em.isWrappedChain(wrappedChain)).toBe(true);
    expect(em.isWrappedChain(A)).toBe(false);
  });

  it("test_wrapping_empty_chain_raises_exception", () => {
    expect(() => em.wrapSimpleChain([])).toThrow();
  });

  it("test_wrapping_single_edge_raises_exception", () => {
    expect(() => em.wrapSimpleChain([A])).toThrow();
  });

  it("test_wrapping_unlinked_edges_raises_exception", () => {
    expect(() => em.wrapSimpleChain([A, C])).toThrow();
  });

  it("test_wrapping_loop_raises_exception", () => {
    expect(() => em.wrapSimpleChain([A, A.reversed()])).toThrow();
  });

  it("test_unwrap_chain", () => {
    const wrappedChain = em.wrapSimpleChain(edges());
    const chain = em.unwrapSimpleChain(wrappedChain);
    expect(chain.length).toBe(5);
    expect(chain).toEqual(edges());
  });

  it("test_unwrap_reversed_chain", () => {
    const wrappedChain = em.wrapSimpleChain(edges());
    const reversedEdge = wrappedChain.reversed();
    const chain = em.unwrapSimpleChain(reversedEdge);
    expect(chain.length).toBe(5);
    expect(chain[0]!.start.isclose(reversedEdge.start)).toBe(true);
    expect(chain[chain.length - 1]!.end.isclose(reversedEdge.end)).toBe(true);

    expect(chain[0]!.isEqual(edges()[4]!)).toBe(true);
    expect(chain[0]!.isReverse).toBe(!edges()[4]!.isReverse);
    expect(chain[chain.length - 1]!.isEqual(edges()[0]!)).toBe(true);
    expect(chain[chain.length - 1]!.isReverse).toBe(!edges()[0]!.isReverse);
  });

  it("test_unwrapping_single_edge", () => {
    const result = em.unwrapSimpleChain(A);
    expect(result.length).toBe(1);
    expect(result[0]!.isEqual(A)).toBe(true);
  });

  it("test_flatten_nested_edges", () => {
    const de = em.wrapSimpleChain([D, E]);
    const ab = em.wrapSimpleChain([A, B]);
    const cde = em.wrapSimpleChain([C, de]);
    const abcde = em.wrapSimpleChain([ab, cde]);
    expect(collectOrdered([...em.flatten(abcde)])).toBe("A,B,C,D,E");
  });

  it("test_flatten_empty_sequence", () => {
    expect([...em.flatten([])].length).toBe(0);
  });
});

describe("TestOpenChainFinder", () => {
  it("test_find_all_open_chains", () => {
    //   0   1   2   3   4
    // 3 +---+---+-E-+-F-+
    //   |   |   D   |   |
    // 2 +-A-+-B-+-C-+---+
    //   |   G   |   |   |
    // 1 +---+-H-+---+---+
    //   |   |   I   |   |
    // 0 +---+---+---+---+
    const A = em.makeEdge([0, 2], [1, 2], -1, "A");
    const B = em.makeEdge([1, 2], [2, 2], -1, "B");
    const C = em.makeEdge([2, 2], [3, 2], -1, "C");
    const D = em.makeEdge([2, 2], [2, 3], -1, "D");
    const E = em.makeEdge([2, 3], [3, 3], -1, "E");
    const F = em.makeEdge([3, 3], [4, 3], -1, "F");
    const G = em.makeEdge([1, 2], [1, 1], -1, "G");
    const H = em.makeEdge([1, 1], [2, 1], -1, "H");
    const I = em.makeEdge([2, 1], [2, 0], -1, "I");
    const edges = [H, C, E, D, B, G, F, A, I];
    const combinations = em.findAllOpenChains(new em.Deposit(edges));
    expect(combinations.length).toBe(6);
    expect(combinations[0]!.length).toBe(3);
    expect(["A,B,C", "C,B,A"]).toContain(collect(combinations[0]!));
    expect(combinations[combinations.length - 1]!.length).toBe(7);
    expect(["I,H,G,B,D,E,F", "F,E,D,B,G,H,I"]).toContain(
      collect(combinations[combinations.length - 1]!),
    );
  });

  it("test_does_not_detect_closed_loops", () => {
    // 1 +-C-+
    //   |   |
    //   D   B
    //   |   |
    // 0 +-A-+
    const A = em.makeEdge([0, 0], [1, 0]);
    const B = em.makeEdge([1, 0], [1, 1]);
    const C = em.makeEdge([1, 1], [0, 1]);
    const D = em.makeEdge([0, 1], [0, 0]);
    const deposit = new em.Deposit([A, B, C, D]);
    expect(em.findAllOpenChains(deposit).length).toBe(0);
  });

  it("test_not_does_detect_indirect_loops", () => {
    // 1 +-C-+
    //   |   |
    //   D   B
    //   |   |
    // 0 +-A-+-E-+
    const A = em.makeEdge([0, 0], [1, 0], -1, "A");
    const B = em.makeEdge([1, 0], [1, 1], -1, "B");
    const C = em.makeEdge([1, 1], [0, 1], -1, "C");
    const D = em.makeEdge([0, 1], [0, 0], -1, "D");
    const E = em.makeEdge([1, 0], [2, 0], -1, "E");
    const deposit = new em.Deposit([A, B, C, D, E]);
    const result = new Set(
      em.findAllOpenChains(deposit).map((s) => collect(s)),
    );
    expect(result.size).toBe(0);
  });
});

describe("TestFindLoopByEdge", () => {
  //   0   1   2
  // 2 +-F-+-E-+
  //   G   J   D
  // 1 +-K-+-L-+
  //   H   I   C
  // 0 +-A-+-B-+
  const edges = grid();
  const edge = (payload: string): em.Edge => {
    for (const e of edges) {
      if (e.payload === payload) return e;
    }
    throw new Error(`edge ${payload} does not exist`);
  };

  it("test_search_continuation_clockwise", () => {
    const loop = em.findLoopByEdge(new em.Deposit(edges), edge("A"), true);
    expect(loop.length).toBe(4);
    expect(collect(loop)).toBe("A,I,K,H");
  });

  it("test_search_continuation_counter_clockwise", () => {
    const loop = em.findLoopByEdge(new em.Deposit(edges), edge("A"), false);
    expect(loop.length).toBe(8);
    expect(collect(loop)).toBe("A,B,C,D,E,F,G,H");
  });
});

it("test_filter_coincident_edges", () => {
  const edges = grid();
  edges.push(...grid()); // 2x the same edges
  expect(em.filterCoincidentEdges(new em.Deposit(edges)).length).toBe(12);
});

describe("TestFilterCloseVertices", () => {
  it("test_coincident_vertices", () => {
    const vertices = Vec3.list([[0, 0], [0, 0], [1, 1], [1, 1]]);
    const rt = new RTree(vertices);
    const result = em.filterCloseVertices(rt, 1e-9);
    // You don't know which vertices were removed!
    expect(result.size).toBe(2);
  });

  it("test_chain_of_close_vertices", () => {
    const vertices = Vec3.list([[0, 0], [1, 0], [2, 0], [3, 0]]);
    const rt = new RTree(vertices);
    const result = em.filterCloseVertices(rt, 1);
    expect(result.size).toBe(2);
  });

  it("test_grid_of_close_vertices", () => {
    const vertices = Vec3.list([
      [0, 0], [1, 0], [2, 0], [3, 0],
      [0, 1], [1, 1], [2, 1], [3, 1],
      [0, 2], [1, 2], [2, 2], [3, 2],
      [0, 3], [1, 3], [2, 3], [3, 3],
    ]);
    const rt = new RTree(vertices);
    const result = em.filterCloseVertices(rt, 1);
    expect(result.size).toBe(8);
  });
});

describe("TestSortEdgesByAngle", () => {
  //   0   1   2
  // 2 +---+---+
  //   |\  |  /|
  //   | D C B |
  //   |  \|/  |
  // 1 +-E-+-A-+
  //   |  /|\  |
  //   | F G H |
  //   |/  |  \|
  // 0 +---+---+
  const A = em.makeEdge([1, 1], [2, 1], -1, "A");
  const B = em.makeEdge([1, 1], [2, 2], -1, "B");
  const C = em.makeEdge([1, 1], [1, 2], -1, "C");
  const D = em.makeEdge([1, 1], [0, 2], -1, "D");
  const E = em.makeEdge([1, 1], [0, 1], -1, "E");
  const F = em.makeEdge([1, 1], [0, 0], -1, "F");
  const G = em.makeEdge([1, 1], [1, 0], -1, "G");
  const H = em.makeEdge([1, 1], [2, 0], -1, "H");

  it("test_edges_B_C_base_A", () => {
    const result = em.sortEdgesToBase([C, B], A.reversed());
    expect(result[0]).toBe(B);
    expect(result[1]).toBe(C);
  });

  it("test_edges_G_H_base_A", () => {
    const result = em.sortEdgesToBase([G, H], A.reversed());
    expect(result[0]).toBe(G);
    expect(result[1]).toBe(H);
  });

  it("test_edges_B_H_base_A", () => {
    const result = em.sortEdgesToBase([H, B], A.reversed());
    expect(result[0]).toBe(B);
    expect(result[1]).toBe(H);
  });

  it("test_edges_A_B_base_C", () => {
    const result = em.sortEdgesToBase([A, B], C.reversed());
    expect(result[0]).toBe(A);
    expect(result[1]).toBe(B);
  });

  it("test_edges_D_E_base_C", () => {
    const result = em.sortEdgesToBase([D, E], C.reversed());
    expect(result[0]).toBe(D);
    expect(result[1]).toBe(E);
  });

  it("test_edges_B_D_base_C", () => {
    const result = em.sortEdgesToBase([B, D], C.reversed());
    expect(result[0]).toBe(D);
    expect(result[1]).toBe(B);
  });
});

describe("TestSubtractEdges", () => {
  it("test_subtract_nothing", () => {
    const edges = grid();
    const result = em.subtractEdges(edges, []);
    expect(result.length).toBe(edges.length);
  });

  it("test_subtract_from_nothing", () => {
    const edges = grid();
    const result = em.subtractEdges([], edges);
    expect(result.length).toBe(0);
  });

  it("test_subtract_one_edge", () => {
    const edges = grid();
    const first = edges[0]!;
    const result = em.subtractEdges(edges, [first]);
    expect(result.length).toBe(edges.length - 1);
    expect(result.some((e) => e.isEqual(first))).toBe(false);
  });

  it("test_subtract_two_edges", () => {
    const edges = grid();
    const two = edges.slice(0, 2);
    const result = em.subtractEdges(edges, two);
    expect(result.length).toBe(edges.length - 2);
    expect(result.some((e) => e.isEqual(two[0]!))).toBe(false);
    expect(result.some((e) => e.isEqual(two[1]!))).toBe(false);
  });
});
