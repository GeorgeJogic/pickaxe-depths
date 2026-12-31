export interface NavPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface NavNode {
  readonly id: number;
  readonly pos: NavPoint;
  readonly neighbors: number[];
}

export class NavigationGrid {
  private readonly nodes: NavNode[] = [];

  constructor(rings = 3, segments = 12, radius = 3.85) {
    const heights = [0.4, 2.0, 3.6];

    for (let r = 0; r < rings; r++) {
      const y = heights[r] ?? 0.4 + r * 1.6;
      for (let s = 0; s < segments; s++) {
        const angle = (s / segments) * Math.PI * 2;
        this.nodes.push({
          id: r * segments + s,
          pos: {
            x: Math.cos(angle) * radius,
            y,
            z: Math.sin(angle) * radius,
          },
          neighbors: [],
        });
      }
    }

    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segments; s++) {
        const id = r * segments + s;
        const left = r * segments + ((s - 1 + segments) % segments);
        const right = r * segments + ((s + 1) % segments);
        this.nodes[id].neighbors.push(left, right);

        if (r > 0) {
          this.nodes[id].neighbors.push((r - 1) * segments + s);
        }
        if (r < rings - 1) {
          this.nodes[id].neighbors.push((r + 1) * segments + s);
        }
      }
    }
  }

  private distance(a: NavPoint, b: NavPoint): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  findNearestNode(pos: NavPoint): number {
    let bestId = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const d = this.distance(pos, this.nodes[i].pos);
      if (d < bestDist) {
        bestDist = d;
        bestId = i;
      }
    }
    return bestId;
  }

  findPath(start: NavPoint, goal: NavPoint): NavPoint[] {
    const startId = this.findNearestNode(start);
    const goalId = this.findNearestNode(goal);

    if (startId === goalId) {
      return [goal];
    }

    const openSet = new Set<number>([startId]);
    const cameFrom = new Map<number, number>();
    const gScore = new Map<number, number>([[startId, 0]]);
    const fScore = new Map<number, number>([
      [startId, this.distance(this.nodes[startId].pos, this.nodes[goalId].pos)],
    ]);

    while (openSet.size > 0) {
      let current = -1;
      let lowestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }

      if (current === goalId) {
        const path: NavPoint[] = [goal];
        let step: number | undefined = current;
        while (step !== undefined && step !== startId) {
          path.push(this.nodes[step].pos);
          step = cameFrom.get(step);
        }
        path.reverse();
        return path;
      }

      openSet.delete(current);
      const currentNode = this.nodes[current];
      const currentG = gScore.get(current) ?? Infinity;

      for (const neighborId of currentNode.neighbors) {
        const tentativeG =
          currentG + this.distance(currentNode.pos, this.nodes[neighborId].pos);
        if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
          cameFrom.set(neighborId, current);
          gScore.set(neighborId, tentativeG);
          fScore.set(
            neighborId,
            tentativeG + this.distance(this.nodes[neighborId].pos, this.nodes[goalId].pos),
          );
          openSet.add(neighborId);
        }
      }
    }

    return [goal];
  }
}
