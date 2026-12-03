<?php

// @phpstan-type alias

namespace Types;

/** @phpstan-type Pair array{user: User, post: Post} */
class Defs {
    /** @return Pair */
    public function pair(): array { return anything(); }
}
(new Defs())->pair()['post']->/*|*/postOnly();
