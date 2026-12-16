<?php

namespace App\Providers;

use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Laravel\Passport\Passport;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Apparaat-login gebruiken we niet; hier, want Passport registreert zijn routes vóór boot().
        Passport::$deviceCodeGrantEnabled = false;
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();

        // Koppeling met Claude: toestemmingsscherm niet in een andere site te verstoppen (clickjacking op Toestaan).
        Passport::authorizationView(fn (array $p) => response()->view('mcp.authorize', $p)
            ->header('X-Frame-Options', 'DENY')->header('Content-Security-Policy', "frame-ancestors 'none'"));
        // Sleutel verloopt na een uur; Claude ververst zelf. Na 30 dagen niet gebruikt opnieuw koppelen.
        Passport::tokensExpireIn(now()->addHour());
        Passport::refreshTokensExpireIn(now()->addDays(30));
        Gate::define('analyse', fn (User $u) => in_array(strtolower($u->email), config('testsuite.beheerders'), true));
        RateLimiter::for('mcp', fn (Request $r) => Limit::perMinute(60)->by($r->user()?->id ?: $r->ip()));
        RateLimiter::for('mcp-oauth', fn (Request $r) => Limit::perMinute(20)->by($r->ip()));
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
