<?php

// Enum::from() and ::cases()[0]
// expect: statusOnly

namespace Types;

enum Status: string {
    case Open = 'open';
    public function statusOnly(): string { return ''; }
}
Status::cases()[0]->/*|*/statusOnly();
