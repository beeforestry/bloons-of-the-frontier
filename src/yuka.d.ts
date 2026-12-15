// Minimal typings for the subset of Yuka (MIT) used by src/fps/fpai.ts.
declare module 'yuka' {
  export class Vector3 { constructor(x?: number, y?: number, z?: number); x: number; y: number; z: number; set(x: number, y: number, z: number): this; add(v: Vector3): this; multiplyScalar(s: number): this }
  export class GameEntity { neighbors: GameEntity[]; position: Vector3 }
  export class Vehicle extends GameEntity { maxSpeed: number }
  export class Path { clear(): this; add(w: Vector3): this }
  export class SteeringBehavior { weight: number; calculate(v: Vehicle, force: Vector3, dt?: number): Vector3 }
  export class FollowPathBehavior extends SteeringBehavior { constructor(path?: Path, nextWaypointDistance?: number); path: Path }
  export class OffsetPursuitBehavior extends SteeringBehavior { constructor(leader?: Vehicle | null, offset?: Vector3); offset: Vector3 }
  export class SeparationBehavior extends SteeringBehavior {}
}
