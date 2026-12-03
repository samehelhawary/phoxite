<?php

// What every case of cases/ has to work with. A member named `…Only` exists on one class
// alone, so offering it says which class a type was inferred to be.

namespace Types;

class User {
    public string $name = '';
    public function userOnly(): void {}
    public function fluent(): static { return $this; }
    /** @return $this */
    public function chain() { return $this; }
    public static function make(): static { return new static(); }
    /** @return Collection<int, static> */
    public static function all() { return new Collection([]); }
}
class Admin extends User {
    public function adminOnly(): void {}
}
class Post {
    public string $title = '';
    public function postOnly(): void {}
}
/** @template T */
class Box {
    /** @param T $v */
    public function __construct(public mixed $v) {}
    /** @return T */
    public function get(): mixed { return $this->v; }
    /**
     * @template U
     * @param callable(T): U $f
     * @return Box<U>
     */
    public function map(callable $f): Box { return new Box($f($this->v)); }
    /**
     * @template V
     * @param V $v
     * @return Box<V>
     */
    public static function of(mixed $v): Box { return new Box($v); }
}
/**
 * @template TKey of array-key
 * @template TValue
 * @implements \IteratorAggregate<TKey, TValue>
 */
class Collection implements \IteratorAggregate {
    /** @param array<TKey, TValue> $items */
    public function __construct(private array $items) {}
    /** @return TValue|null */
    public function first(): mixed { return null; }
    /**
     * @template R
     * @param callable(TValue): R $cb
     * @return Collection<TKey, R>
     */
    public function map(callable $cb): Collection { return new Collection([]); }
    /**
     * @param callable(TValue): bool $cb
     * @return static
     */
    public function filter(callable $cb): static { return $this; }
    /** @param callable(TValue, TKey): void $cb */
    public function each(callable $cb): void {}
    /** @return array<TKey, TValue> */
    public function all(): array { return $this->items; }
    /** @return \ArrayIterator<TKey, TValue> */
    public function getIterator(): \ArrayIterator { return new \ArrayIterator($this->items); }
}
function makeUser(): User { return new User(); }
/** @return mixed */
function anything() { return null; }
