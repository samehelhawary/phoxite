<?php

// @implements Repo<User>

namespace Types;

/** @template T */
interface Repo {
    /** @return T */
    public function find(int $id);
}
/** @implements Repo<User> */
class UserRepo implements Repo {
    public function find(int $id) { return anything(); }
}
(new UserRepo())->find(1)->/*|*/userOnly();
