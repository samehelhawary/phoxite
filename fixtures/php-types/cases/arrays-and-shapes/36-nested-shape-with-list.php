<?php

// nested shape with list

namespace Types;

/** @return array{items: list<array{owner: User}>} */
function deep(): array { return anything(); }
$d = deep();
$d['items'][0]['owner']->/*|*/userOnly();
