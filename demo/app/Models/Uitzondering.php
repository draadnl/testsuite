<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Collection as Lijst;
use Illuminate\Database\Eloquent\Model;

/**
 * Een bevinding die op deze site klopt zoals hij is (bijv. /login hoort noindex te hebben).
 * Telt niet mee in de score en staat niet in de werklijst.
 */
class Uitzondering extends Model
{
    protected $table = 'uitzonderingen';

    protected $guarded = [];

    public static function site(?string $url): string
    {
        return (string) parse_url((string) $url, PHP_URL_HOST);
    }

    public static function pad(?string $url): string
    {
        return rtrim((string) (parse_url((string) $url, PHP_URL_PATH) ?: '/'), '/') ?: '/';
    }

    public static function voor(string $url): Collection
    {
        return static::where('site', static::site($url))->get();
    }

    public function raakt(string $theme, string $id, ?string $where): bool
    {
        return $this->theme === $theme && $this->check_id === $id && ($this->path === null || $this->path === static::pad($where));
    }

    /** Checks zonder de uitgezonderde. */
    public static function filterChecks(array $checks, Lijst $u): array
    {
        if ($u->isEmpty()) {
            return $checks;
        }

        return array_values(array_filter($checks, fn ($c) => ! $u->contains(fn ($x) => $x->raakt($c['theme'], $c['id'], $c['where']))));
    }

    /** Bevindingen zonder uitgezonderde pagina's; een bevinding zonder pagina's valt weg. */
    public static function filterFindings(array $findings, Lijst $u): array
    {
        if ($u->isEmpty()) {
            return $findings;
        }
        $out = [];
        foreach ($findings as $f) {
            $f['pages'] = array_values(array_filter($f['pages'], fn ($p) => ! $u->contains(fn ($x) => $x->raakt($f['theme'], $f['id'], $p['url']))));
            if ($f['pages']) {
                $out[] = $f;
            }
        }

        return $out;
    }
}
