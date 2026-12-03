<?php

// @use Holds<Post> (generic trait)

namespace Types;

/** @template T */
trait Holds {
    /** @return T */
    public function held() { return anything(); }
}
class Holder {
    /** @use Holds<Post> */
    use Holds;
}
(new Holder())->held()->/*|*/postOnly();
