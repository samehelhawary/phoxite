<?php

// @phpstan-import-type

namespace Types;

/** @phpstan-type Pair array{user: User, post: Post} */
class Defs {}
/** @phpstan-import-type Pair from Defs */
class Uses {
    /** @return Pair */
    public function pair(): array { return anything(); }
}
(new Uses())->pair()['user']->/*|*/userOnly();
