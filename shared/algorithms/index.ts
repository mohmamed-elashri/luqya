export class DynamicArray<T> implements Iterable<T> {
  private items: T[];
  constructor(values: Iterable<T> = []) {
    this.items = Array.from(values);
  }
  get length() {
    return this.items.length;
  }
  get(index: number) {
    return this.items[index];
  }
  set(index: number, value: T) {
    if (index < 0 || index >= this.length)
      throw new RangeError("index out of bounds");
    this.items[index] = value;
  }
  push(value: T) {
    this.items.push(value);
    return this.length;
  }
  insert(index: number, value: T) {
    if (index < 0 || index > this.length)
      throw new RangeError("index out of bounds");
    this.items.splice(index, 0, value);
  }
  removeAt(index: number) {
    if (index < 0 || index >= this.length) return undefined;
    return this.items.splice(index, 1)[0];
  }
  clear() {
    this.items = [];
  }
  toArray() {
    return [...this.items];
  }
  [Symbol.iterator]() {
    return this.items[Symbol.iterator]();
  }
}

class ListNode<T> {
  next: ListNode<T> | null = null;
  constructor(public value: T) {}
}
export class LinkedList<T> implements Iterable<T> {
  private head: ListNode<T> | null = null;
  private tail: ListNode<T> | null = null;
  length = 0;
  append(value: T) {
    const node = new ListNode(value);
    if (this.tail) this.tail.next = node;
    else this.head = node;
    this.tail = node;
    this.length++;
  }
  prepend(value: T) {
    const node = new ListNode(value);
    node.next = this.head;
    this.head = node;
    if (!this.tail) this.tail = node;
    this.length++;
  }
  shift() {
    if (!this.head) return undefined;
    const value = this.head.value;
    this.head = this.head.next;
    if (!this.head) this.tail = null;
    this.length--;
    return value;
  }
  toArray() {
    return [...this];
  }
  *[Symbol.iterator](): Iterator<T> {
    let node = this.head;
    while (node) {
      yield node.value;
      node = node.next;
    }
  }
}

export class Stack<T> {
  private values: T[] = [];
  get size() {
    return this.values.length;
  }
  push(value: T) {
    this.values.push(value);
  }
  pop() {
    return this.values.pop();
  }
  peek() {
    return this.values[this.values.length - 1];
  }
  clear() {
    this.values = [];
  }
}
export class Queue<T> {
  private values: T[] = [];
  private head = 0;
  get size() {
    return this.values.length - this.head;
  }
  enqueue(value: T) {
    this.values.push(value);
  }
  dequeue() {
    if (!this.size) return undefined;
    const value = this.values[this.head++];
    if (this.head > 64 && this.head * 2 > this.values.length) {
      this.values = this.values.slice(this.head);
      this.head = 0;
    }
    return value;
  }
  peek() {
    return this.values[this.head];
  }
}

export class PriorityQueue<T> {
  private heap: T[] = [];
  constructor(private readonly compare: (a: T, b: T) => number) {}
  get size() {
    return this.heap.length;
  }
  peek() {
    return this.heap[0];
  }
  push(value: T) {
    this.heap.push(value);
    this.siftUp(this.heap.length - 1);
  }
  pop() {
    if (!this.heap.length) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }
  private siftUp(index: number) {
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.compare(this.heap[index], this.heap[parent]) >= 0) break;
      [this.heap[index], this.heap[parent]] = [
        this.heap[parent],
        this.heap[index],
      ];
      index = parent;
    }
  }
  private siftDown(index: number) {
    for (;;) {
      const left = index * 2 + 1,
        right = left + 1;
      let best = index;
      if (
        left < this.heap.length &&
        this.compare(this.heap[left], this.heap[best]) < 0
      )
        best = left;
      if (
        right < this.heap.length &&
        this.compare(this.heap[right], this.heap[best]) < 0
      )
        best = right;
      if (best === index) return;
      [this.heap[index], this.heap[best]] = [this.heap[best], this.heap[index]];
      index = best;
    }
  }
}

/** Stable scheduling: lower rank, earlier time, then FIFO for tied keys. */
export function prioritySchedule<T>(
  values: readonly T[],
  rank: (value: T) => number,
  time: (value: T) => number
): T[] {
  const heap = new PriorityQueue<{
    value: T;
    rank: number;
    time: number;
    sequence: number;
  }>((a, b) => a.rank - b.rank || a.time - b.time || a.sequence - b.sequence);
  values.forEach((value, sequence) =>
    heap.push({ value, rank: rank(value), time: time(value), sequence })
  );
  const result: T[] = [];
  const fifo = new Queue<T>();
  let groupRank: number | undefined;
  const drain = () => {
    while (fifo.size) result.push(fifo.dequeue()!);
  };
  while (heap.size) {
    const next = heap.pop()!;
    if (groupRank !== undefined && groupRank !== next.rank) drain();
    groupRank = next.rank;
    fifo.enqueue(next.value);
  }
  drain();
  return result;
}

export class HashTable<V> {
  private buckets: Array<Array<[string, V]>>;
  private entries = 0;
  constructor(private capacity = 53) {
    this.buckets = Array.from({ length: capacity }, () => []);
  }
  get size() {
    return this.entries;
  }
  private hash(key: string) {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % this.capacity;
  }
  set(key: string, value: V) {
    const bucket = this.buckets[this.hash(key)];
    const pair = bucket.find(([k]) => k === key);
    if (pair) pair[1] = value;
    else {
      bucket.push([key, value]);
      this.entries++;
      if (this.entries / this.capacity > 0.75)
        this.resize(this.capacity * 2 + 1);
    }
  }
  get(key: string) {
    return this.buckets[this.hash(key)].find(([k]) => k === key)?.[1];
  }
  has(key: string) {
    return this.buckets[this.hash(key)].some(([k]) => k === key);
  }
  delete(key: string) {
    const bucket = this.buckets[this.hash(key)];
    const index = bucket.findIndex(([k]) => k === key);
    if (index < 0) return false;
    bucket.splice(index, 1);
    this.entries--;
    return true;
  }
  private resize(next: number) {
    const pairs = this.buckets.flat();
    this.capacity = next;
    this.buckets = Array.from({ length: next }, () => []);
    this.entries = 0;
    for (const [key, value] of pairs) this.set(key, value);
  }
}

type TreeNode<K, V> = {
  key: K;
  value: V;
  left: TreeNode<K, V> | null;
  right: TreeNode<K, V> | null;
};
export class BinarySearchTree<K, V> {
  private root: TreeNode<K, V> | null = null;
  constructor(private readonly compare: (a: K, b: K) => number) {}
  insert(key: K, value: V) {
    const add = (node: TreeNode<K, V> | null): TreeNode<K, V> => {
      if (!node) return { key, value, left: null, right: null };
      const c = this.compare(key, node.key);
      if (!c) node.value = value;
      else if (c < 0) node.left = add(node.left);
      else node.right = add(node.right);
      return node;
    };
    this.root = add(this.root);
  }
  find(key: K): V | undefined {
    let node = this.root;
    while (node) {
      const c = this.compare(key, node.key);
      if (!c) return node.value;
      node = c < 0 ? node.left : node.right;
    }
    return undefined;
  }
  inOrder(): Array<{ key: K; value: V }> {
    const result: Array<{ key: K; value: V }> = [];
    const walk = (node: TreeNode<K, V> | null) => {
      if (!node) return;
      walk(node.left);
      result.push({ key: node.key, value: node.value });
      walk(node.right);
    };
    walk(this.root);
    return result;
  }
  /** Tree height in nodes; a single node has height 1. Shown beside AVL in the lab. */
  get height(): number {
    const walk = (node: TreeNode<K, V> | null): number =>
      node ? 1 + Math.max(walk(node.left), walk(node.right)) : 0;
    return walk(this.root);
  }
}

/** Folds Arabic letter variants, drops diacritics and tatweel, converts
 *  Arabic-Indic digits, and lowercases, so "أَحْمَد" and "احمد" reach the same
 *  trie path. Used by the title autocomplete. */
export function normalizeSearchText(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u0622\u0623\u0625]/g, "\u0627")
    .replace(/\u0649/g, "\u064a")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u064b-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0660-\u0669]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .trim();
}

export type TrieMatch<V> = { word: string; values: V[] };

class TrieNode<V> {
  children = new Map<string, TrieNode<V>>();
  values: V[] | null = null;
  label = "";
}

/**
 * Hand-written trie (prefix tree) backing the report-title autocomplete.
 * Every node is one character of the normalized title; a node that ends a
 * title keeps its original spelling and every report that used it.
 */
export class Trie<V> {
  private root = new TrieNode<V>();
  private wordCount = 0;
  get size() {
    return this.wordCount;
  }
  insert(word: string, value: V) {
    const key = normalizeSearchText(word);
    if (!key) return;
    let node = this.root;
    for (const char of key) {
      let next = node.children.get(char);
      if (!next) {
        next = new TrieNode<V>();
        node.children.set(char, next);
      }
      node = next;
    }
    if (!node.values) {
      node.values = [];
      node.label = word.trim();
      this.wordCount++;
    }
    node.values.push(value);
  }
  private locate(prefix: string) {
    let node: TrieNode<V> | undefined = this.root;
    for (const char of normalizeSearchText(prefix)) {
      node = node.children.get(char);
      if (!node) return undefined;
    }
    return node;
  }
  get(word: string): V[] {
    return this.locate(word)?.values?.slice() ?? [];
  }
  has(word: string) {
    return Boolean(this.locate(word)?.values);
  }
  /** Titles starting with `prefix`: shortest first, then alphabetical. */
  autocomplete(prefix: string, limit = 8): TrieMatch<V>[] {
    const start = this.locate(prefix);
    if (!start || limit < 1) return [];
    const matches: TrieMatch<V>[] = [];
    const walk = (node: TrieNode<V>) => {
      if (node.values)
        matches.push({ word: node.label, values: node.values.slice() });
      for (const child of node.children.values()) walk(child);
    };
    walk(start);
    return matches
      .sort(
        (a, b) => a.word.length - b.word.length || a.word.localeCompare(b.word)
      )
      .slice(0, limit);
  }
  remove(word: string): boolean {
    const key = normalizeSearchText(word);
    if (!key) return false;
    const path: Array<{ node: TrieNode<V>; char: string }> = [];
    let node: TrieNode<V> | undefined = this.root;
    for (const char of key) {
      node = node.children.get(char);
      if (!node) return false;
      path.push({ node, char });
    }
    if (!node.values) return false;
    node.values = null;
    node.label = "";
    this.wordCount--;
    for (let i = path.length - 1; i > 0; i--) {
      const current = path[i].node;
      if (current.values || current.children.size) break;
      path[i - 1].node.children.delete(path[i].char);
    }
    return true;
  }
}

type AVLNode<K, V> = {
  key: K;
  value: V;
  left: AVLNode<K, V> | null;
  right: AVLNode<K, V> | null;
  height: number;
};
function treeHeight<K, V>(node: AVLNode<K, V> | null) {
  return node?.height ?? 0;
}

/**
 * Hand-written AVL tree: a self-balancing binary search tree that keeps the
 * report-ID index O(log n) even when ids arrive already sorted.
 */
export class AVLTree<K, V> {
  private root: AVLNode<K, V> | null = null;
  private count = 0;
  private rotationCount = 0;
  constructor(private readonly compare: (a: K, b: K) => number) {}
  get size() {
    return this.count;
  }
  get height() {
    return this.root?.height ?? 0;
  }
  get rotations() {
    return this.rotationCount;
  }
  insert(key: K, value: V) {
    this.root = this.insertNode(this.root, key, value);
  }
  private insertNode(
    node: AVLNode<K, V> | null,
    key: K,
    value: V
  ): AVLNode<K, V> {
    if (!node) {
      this.count++;
      return { key, value, left: null, right: null, height: 1 };
    }
    const order = this.compare(key, node.key);
    if (order === 0) {
      node.value = value;
      return node;
    }
    if (order < 0) node.left = this.insertNode(node.left, key, value);
    else node.right = this.insertNode(node.right, key, value);
    node.height = 1 + Math.max(treeHeight(node.left), treeHeight(node.right));
    const balance = treeHeight(node.left) - treeHeight(node.right);
    if (balance > 1 && this.compare(key, node.left!.key) < 0)
      return this.rotateRight(node);
    if (balance < -1 && this.compare(key, node.right!.key) > 0)
      return this.rotateLeft(node);
    if (balance > 1 && this.compare(key, node.left!.key) > 0) {
      node.left = this.rotateLeft(node.left!);
      return this.rotateRight(node);
    }
    if (balance < -1 && this.compare(key, node.right!.key) < 0) {
      node.right = this.rotateRight(node.right!);
      return this.rotateLeft(node);
    }
    return node;
  }
  private rotateRight(node: AVLNode<K, V>) {
    const pivot = node.left!;
    node.left = pivot.right;
    pivot.right = node;
    node.height = 1 + Math.max(treeHeight(node.left), treeHeight(node.right));
    pivot.height =
      1 + Math.max(treeHeight(pivot.left), treeHeight(pivot.right));
    this.rotationCount++;
    return pivot;
  }
  private rotateLeft(node: AVLNode<K, V>) {
    const pivot = node.right!;
    node.right = pivot.left;
    pivot.left = node;
    node.height = 1 + Math.max(treeHeight(node.left), treeHeight(node.right));
    pivot.height =
      1 + Math.max(treeHeight(pivot.left), treeHeight(pivot.right));
    this.rotationCount++;
    return pivot;
  }
  find(key: K): V | undefined {
    let node = this.root;
    while (node) {
      const order = this.compare(key, node.key);
      if (!order) return node.value;
      node = order < 0 ? node.left : node.right;
    }
    return undefined;
  }
  inOrder(): Array<{ key: K; value: V }> {
    const result: Array<{ key: K; value: V }> = [];
    const walk = (node: AVLNode<K, V> | null) => {
      if (!node) return;
      walk(node.left);
      result.push({ key: node.key, value: node.value });
      walk(node.right);
    };
    walk(this.root);
    return result;
  }
  /** One array per tree level, for the algorithm lab. */
  levels(): Array<Array<{ key: K; value: V }>> {
    const result: Array<Array<{ key: K; value: V }>> = [];
    let current: Array<AVLNode<K, V>> = this.root ? [this.root] : [];
    while (current.length) {
      result.push(current.map(node => ({ key: node.key, value: node.value })));
      const next: Array<AVLNode<K, V>> = [];
      for (const node of current) {
        if (node.left) next.push(node.left);
        if (node.right) next.push(node.right);
      }
      current = next;
    }
    return result;
  }
  isBalanced(): boolean {
    const check = (node: AVLNode<K, V> | null): boolean => {
      if (!node) return true;
      if (
        Math.abs(treeHeight(node.left) - treeHeight(node.right)) > 1 ||
        node.height !==
          1 + Math.max(treeHeight(node.left), treeHeight(node.right))
      )
        return false;
      return check(node.left) && check(node.right);
    };
    return check(this.root);
  }
}

export class Graph {
  private adjacency: Record<string, Array<{ to: string; weight: number }>> =
    Object.create(null);
  addVertex(vertex: string) {
    this.adjacency[vertex] ??= [];
  }
  addEdge(from: string, to: string, weight = 1, bidirectional = true) {
    this.addVertex(from);
    this.addVertex(to);
    this.adjacency[from].push({ to, weight });
    if (bidirectional) this.adjacency[to].push({ to: from, weight });
  }
  neighbors(vertex: string) {
    return this.adjacency[vertex] ?? [];
  }
  bfs(start: string) {
    const queue = new Queue<string>(),
      seen = new Set<string>(),
      order: string[] = [];
    if (!(start in this.adjacency)) return order;
    queue.enqueue(start);
    seen.add(start);
    while (queue.size) {
      const current = queue.dequeue()!;
      order.push(current);
      for (const edge of this.neighbors(current))
        if (!seen.has(edge.to)) {
          seen.add(edge.to);
          queue.enqueue(edge.to);
        }
    }
    return order;
  }
  dfs(start: string) {
    const seen = new Set<string>(),
      order: string[] = [];
    const visit = (vertex: string) => {
      if (seen.has(vertex)) return;
      seen.add(vertex);
      order.push(vertex);
      for (const edge of this.neighbors(vertex)) visit(edge.to);
    };
    if (start in this.adjacency) visit(start);
    return order;
  }
  dijkstra(start: string) {
    const dist: Record<string, number> = Object.create(null);
    for (const v of Object.keys(this.adjacency)) dist[v] = Infinity;
    if (!(start in this.adjacency)) return dist;
    dist[start] = 0;
    const pq = new PriorityQueue<{ vertex: string; distance: number }>(
      (a, b) => a.distance - b.distance
    );
    pq.push({ vertex: start, distance: 0 });
    while (pq.size) {
      const current = pq.pop()!;
      if (current.distance !== dist[current.vertex]) continue;
      for (const edge of this.neighbors(current.vertex)) {
        if (edge.weight < 0)
          throw new RangeError("Dijkstra requires non-negative edge weights");
        const candidate = current.distance + edge.weight;
        if (candidate < dist[edge.to]) {
          dist[edge.to] = candidate;
          pq.push({ vertex: edge.to, distance: candidate });
        }
      }
    }
    return dist;
  }
}

export function linearSearch<T>(
  values: readonly T[],
  predicate: (value: T) => boolean
) {
  for (let i = 0; i < values.length; i++) if (predicate(values[i])) return i;
  return -1;
}
export function binarySearchById<T extends { id: number }>(
  sorted: readonly T[],
  id: number
) {
  let lo = 0,
    hi = sorted.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid].id === id) return mid;
    if (sorted[mid].id < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
export function mergeSort<T>(
  values: readonly T[],
  compare: (a: T, b: T) => number
): T[] {
  if (values.length < 2) return [...values];
  const mid = values.length >> 1,
    left = mergeSort(values.slice(0, mid), compare),
    right = mergeSort(values.slice(mid), compare),
    out: T[] = [];
  let i = 0,
    j = 0;
  while (i < left.length && j < right.length)
    out.push(compare(left[i], right[j]) <= 0 ? left[i++] : right[j++]);
  return out.concat(left.slice(i), right.slice(j));
}

export type MatchableReport = {
  id: number;
  kind: "lost" | "found";
  category: string;
  itemType: string;
  color: string;
  description: string;
  locationLabel: string;
  lat?: number | null;
  lng?: number | null;
  occurredAt: Date | string;
};
export type MatchFactor = {
  key: string;
  label: string;
  score: number;
  weight: number;
  detail: string;
};
export type MatchResult<T extends MatchableReport> = {
  report: T;
  score: number;
  factors: MatchFactor[];
  distanceKm: number | null;
};
function normalized(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}
function tokens(value: string) {
  return new Set(
    normalized(value)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(token => token.length > 1)
  );
}
function textSimilarity(a: string, b: string) {
  const aa = tokens(a),
    bb = tokens(b);
  if (!aa.size || !bb.size) return 0;
  let common = 0;
  for (const token of aa) if (bb.has(token)) common++;
  return common / new Set([...aa, ...bb]).size;
}
export function haversineKm(
  a: Pick<MatchableReport, "lat" | "lng">,
  b: Pick<MatchableReport, "lat" | "lng">
) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null)
    return null;
  if (
    ![a.lat, a.lng, b.lat, b.lng].every(Number.isFinite) ||
    Math.abs(a.lat) > 90 ||
    Math.abs(b.lat) > 90 ||
    Math.abs(a.lng) > 180 ||
    Math.abs(b.lng) > 180
  )
    return null;
  const rad = (n: number) => (n * Math.PI) / 180,
    dLat = rad(b.lat - a.lat),
    dLng = rad(b.lng - a.lng),
    x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
export function scoreMatch<T extends MatchableReport>(
  lost: MatchableReport,
  found: T
): MatchResult<T> {
  const factors: MatchFactor[] = [];
  const add = (
    key: string,
    label: string,
    score: number,
    weight: number,
    detail: string
  ) =>
    factors.push({
      key,
      label,
      score: Math.max(0, Math.min(1, score)),
      weight,
      detail,
    });
  const categoryMatch =
    normalized(lost.category) === normalized(found.category);
  add(
    "category",
    "الفئة",
    categoryMatch ? 1 : 0.08,
    22,
    categoryMatch ? "الفئة متطابقة" : "فئة مختلفة"
  );
  const typeMatch = normalized(lost.itemType) === normalized(found.itemType);
  add(
    "type",
    "نوع الغرض",
    typeMatch ? 1 : textSimilarity(lost.itemType, found.itemType),
    14,
    typeMatch ? "نوع الغرض متطابق" : "نوع قريب أو مختلف"
  );
  const colorScore =
    normalized(lost.color) === normalized(found.color)
      ? 1
      : textSimilarity(lost.color, found.color);
  add(
    "color",
    "اللون",
    colorScore,
    18,
    colorScore >= 0.8 ? "اللون متطابق أو قريب" : "اللون غير متطابق"
  );
  const distanceKm = haversineKm(lost, found);
  const placeA = normalized(lost.locationLabel),
    placeB = normalized(found.locationLabel);
  const locationScore =
    distanceKm !== null
      ? Math.exp(-distanceKm / 8)
      : placeA && placeB
        ? placeA === placeB
          ? 1
          : placeA.includes(placeB) || placeB.includes(placeA)
            ? 0.65
            : textSimilarity(placeA, placeB) * 0.65
        : 0;
  add(
    "location",
    "الموقع",
    locationScore,
    20,
    distanceKm !== null
      ? `المسافة التقريبية ${distanceKm.toFixed(1)} كم`
      : locationScore > 0
        ? "تقارب اسم المكان"
        : "الموقع غير محدد"
  );
  const dayGap =
    Math.abs(
      new Date(lost.occurredAt).getTime() - new Date(found.occurredAt).getTime()
    ) / 86_400_000;
  const dateScore = Number.isFinite(dayGap) ? Math.exp(-dayGap / 14) : 0;
  add(
    "date",
    "التاريخ",
    dateScore,
    11,
    Number.isFinite(dayGap)
      ? `فارق زمني ${Math.round(dayGap)} يوم`
      : "التاريخ غير متاح"
  );
  const descriptionScore = textSimilarity(lost.description, found.description);
  add(
    "description",
    "الوصف العام",
    descriptionScore,
    15,
    descriptionScore >= 0.5 ? "تشابه في كلمات الوصف" : "تشابه محدود في الوصف"
  );
  const weightTotal = factors.reduce((sum, factor) => sum + factor.weight, 0);
  const score = Math.round(
    (factors.reduce((sum, factor) => sum + factor.score * factor.weight, 0) /
      weightTotal) *
      100
  );
  return { report: found, score, factors, distanceKm };
}
export function findMatches<T extends MatchableReport>(
  lost: MatchableReport,
  candidates: readonly T[],
  limit = 20
) {
  const heap = new PriorityQueue<MatchResult<T>>(
    (a, b) => b.score - a.score || a.report.id - b.report.id
  );
  for (const candidate of candidates)
    if (candidate.kind === "found" && candidate.id !== lost.id)
      heap.push(scoreMatch(lost, candidate));
  const results: MatchResult<T>[] = [];
  while (heap.size && results.length < limit) results.push(heap.pop()!);
  return results;
}

export function linearSearchAll<T>(
  values: readonly T[],
  predicate: (value: T) => boolean
): T[] {
  const results: T[] = [];
  for (let i = 0; i < values.length; i++)
    if (predicate(values[i])) results.push(values[i]);
  return results;
}
