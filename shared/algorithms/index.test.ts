import { describe, expect, it } from "vitest";
import {
  AVLTree,
  BinarySearchTree,
  DynamicArray,
  Graph,
  HashTable,
  LinkedList,
  PriorityQueue,
  Queue,
  Stack,
  Trie,
  binarySearchById,
  findMatches,
  linearSearch,
  linearSearchAll,
  mergeSort,
  haversineKm,
  normalizeSearchText,
  prioritySchedule,
} from "./index";

describe("custom data structures", () => {
  it("supports dynamic array insertion and removal", () => {
    const a = new DynamicArray([1, 3]);
    a.insert(1, 2);
    expect(a.toArray()).toEqual([1, 2, 3]);
    expect(a.removeAt(0)).toBe(1);
  });
  it("keeps FIFO correct after the queue compacts consumed entries", () => {
    const queue = new Queue<number>();
    for (let n = 0; n < 130; n++) queue.enqueue(n);
    for (let n = 0; n < 70; n++) expect(queue.dequeue()).toBe(n);
    queue.enqueue(130);
    for (let n = 70; n <= 130; n++) expect(queue.dequeue()).toBe(n);
    expect(queue.dequeue()).toBeUndefined();
  });
  it("keeps linked-list append and prepend order", () => {
    const list = new LinkedList<number>();
    list.append(2);
    list.prepend(1);
    list.append(3);
    expect(list.toArray()).toEqual([1, 2, 3]);
  });
  it("provides LIFO stack and FIFO queue behavior", () => {
    const stack = new Stack<number>();
    stack.push(1);
    stack.push(2);
    expect(stack.pop()).toBe(2);
    const queue = new Queue<number>();
    queue.enqueue(1);
    queue.enqueue(2);
    expect(queue.dequeue()).toBe(1);
  });
  it("orders a binary heap by the supplied priority", () => {
    const heap = new PriorityQueue<number>((a, b) => b - a);
    [2, 9, 4].forEach(n => heap.push(n));
    expect([heap.pop(), heap.pop(), heap.pop()]).toEqual([9, 4, 2]);
  });
  it("resolves hash-table collisions and resizes", () => {
    const table = new HashTable<string>(1);
    table.set("alpha", "A");
    table.set("beta", "B");
    table.set("gamma", "C");
    expect(table.get("beta")).toBe("B");
    expect(table.delete("alpha")).toBe(true);
    expect(table.has("alpha")).toBe(false);
  });
  it("indexes values in binary search tree order", () => {
    const tree = new BinarySearchTree<number, string>((a, b) => a - b);
    [8, 3, 10, 1, 6].forEach(n => tree.insert(n, String(n)));
    expect(tree.find(6)).toBe("6");
    expect(tree.inOrder().map(x => x.key)).toEqual([1, 3, 6, 8, 10]);
  });
  it("traverses a graph and finds non-negative shortest paths", () => {
    const graph = new Graph();
    graph.addEdge("A", "B", 2);
    graph.addEdge("A", "C", 5);
    graph.addEdge("B", "C", 1);
    expect(graph.bfs("A")).toEqual(["A", "B", "C"]);
    expect(graph.dijkstra("A").C).toBe(3);
    expect(graph.dfs("A")).toContain("C");
  });
});

describe("search, sorting and matching algorithms", () => {
  const rows = [
    { id: 9, name: "nine" },
    { id: 2, name: "two" },
    { id: 4, name: "four" },
  ];
  it("performs linear and binary search", () => {
    expect(linearSearch(rows, row => row.id === 4)).toBe(2);
    expect(
      binarySearchById(
        mergeSort(rows, (a, b) => a.id - b.id),
        9
      )
    ).toBe(2);
    expect(linearSearchAll(rows, row => row.id > 3).map(row => row.id)).toEqual(
      [9, 4]
    );
  });
  it("merge-sorts without mutating its input", () => {
    const sorted = mergeSort(rows, (a, b) => a.id - b.id);
    expect(sorted.map(row => row.id)).toEqual([2, 4, 9]);
    expect(rows[0].id).toBe(9);
  });
  it("schedules lower-ranked work first and keeps FIFO within a priority", () => {
    const jobs = [
      { id: "late-pending", rank: 0, time: 30 },
      { id: "approved", rank: 1, time: 10 },
      { id: "first-pending", rank: 0, time: 10 },
      { id: "rejected", rank: 2, time: 1 },
    ];
    expect(
      prioritySchedule(
        jobs,
        job => job.rank,
        job => job.time
      ).map(job => job.id)
    ).toEqual(["first-pending", "late-pending", "approved", "rejected"]);
  });
  it("handles empty schedules and preserves insertion order for fully tied keys", () => {
    expect(
      prioritySchedule(
        [],
        () => 0,
        () => 0
      )
    ).toEqual([]);
    const tied = ["first", "second", "third"];
    expect(
      prioritySchedule(
        tied,
        () => 1,
        () => 100
      )
    ).toEqual(tied);
  });
  it("measures valid geographic coordinates and rejects missing or invalid ones", () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(
      111.19,
      1
    );
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: null, lng: 1 })).toBeNull();
    expect(haversineKm({ lat: 91, lng: 0 }, { lat: 0, lng: 1 })).toBeNull();
  });
  it("scores matching lost and found reports with explanations", () => {
    const lost = {
      id: 1,
      kind: "lost" as const,
      category: "Keys",
      itemType: "silver key",
      color: "silver",
      description: "blue tag and small silver key",
      locationLabel: "Downtown",
      occurredAt: "2026-10-01",
    };
    const found = { ...lost, id: 2, kind: "found" as const };
    const result = findMatches(lost, [found]);
    expect(result[0].score).toBe(100);
    expect(result[0].factors.length).toBeGreaterThan(3);
  });
});

describe("trie autocomplete and AVL balancing", () => {
  it("suggests titles that start with the typed prefix, shortest first", () => {
    const trie = new Trie<number>();
    trie.insert("محفظة بنية", 1);
    trie.insert("محفظة جلد", 2);
    trie.insert("محفظة", 3);
    trie.insert("مفتاح فضي", 4);
    expect(trie.size).toBe(4);
    // shortest title first (closest to the typed prefix), then alphabetical
    expect(trie.autocomplete("محف").map(match => match.word)).toEqual([
      "محفظة",
      "محفظة جلد",
      "محفظة بنية",
    ]);
    expect(trie.autocomplete("محف", 2)).toHaveLength(2);
    expect(trie.autocomplete("سيا")).toEqual([]);
    expect(trie.autocomplete("")).toHaveLength(4);
    expect(trie.get("محفظة")).toEqual([3]);
  });
  it("folds Arabic letter variants, diacritics and digits onto one path", () => {
    expect(normalizeSearchText("  أَحْمَد ")).toBe("احمد");
    const trie = new Trie<string>();
    trie.insert("أحمد", "a");
    expect(trie.has("احمد")).toBe(true);
    expect(trie.get("أَحْمَد")).toEqual(["a"]);
    trie.insert("مدرسة", "s");
    expect(trie.get("مدرسه")).toEqual(["s"]);
    trie.insert("بلاغ ٣", "n");
    expect(trie.get("بلاغ 3")).toEqual(["n"]);
  });
  it("keeps every report that shares a title and prunes removed branches", () => {
    const trie = new Trie<number>();
    trie.insert("مفتاح فضي", 1);
    trie.insert("مفتاح فضي", 2);
    expect(trie.get("مفتاح فضي")).toEqual([1, 2]);
    expect(trie.size).toBe(1);
    expect(trie.remove("مفتاح فضي")).toBe(true);
    expect(trie.get("مفتاح فضي")).toEqual([]);
    expect(trie.autocomplete("مفتاح")).toEqual([]);
    expect(trie.size).toBe(0);
    expect(trie.remove("غير موجود")).toBe(false);
  });
  it("keeps an AVL tree shallow when ids arrive already sorted", () => {
    const bst = new BinarySearchTree<number, string>((a, b) => a - b);
    const avl = new AVLTree<number, string>((a, b) => a - b);
    for (let id = 1; id <= 7; id++) {
      bst.insert(id, `r${id}`);
      avl.insert(id, `r${id}`);
    }
    expect(bst.height).toBe(7);
    expect(avl.height).toBe(3);
    expect(avl.rotations).toBe(4);
    expect(avl.isBalanced()).toBe(true);
    expect(avl.size).toBe(7);
    expect(avl.find(6)).toBe("r6");
    expect(avl.find(99)).toBeUndefined();
    expect(avl.inOrder().map(entry => entry.key)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(avl.levels().map(level => level.length)).toEqual([1, 2, 4]);
  });
  it("updates a duplicate AVL key without growing and stays balanced on mixed ids", () => {
    const avl = new AVLTree<number, string>((a, b) => a - b);
    const order = [50, 30, 70, 20, 40, 60, 80, 10, 5, 90, 85];
    order.forEach(id => avl.insert(id, `v${id}`));
    avl.insert(50, "updated");
    expect(avl.size).toBe(order.length);
    expect(avl.find(50)).toBe("updated");
    expect(avl.isBalanced()).toBe(true);
    expect(avl.height).toBeLessThanOrEqual(4);
    expect(new AVLTree<number, string>((a, b) => a - b).height).toBe(0);
  });
});
