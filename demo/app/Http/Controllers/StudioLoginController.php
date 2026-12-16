<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Inloggen via Studio (OAuth met PKCE, publieke client, scope cms:login). Studio laat alleen
 * Draad-medewerkers binnen (Google, @draad.nu); de sleutel bewijst alleen wie je bent.
 * We bewaren de sleutel niet: na het inloggen telt de gewone Laravel-sessie.
 */
class StudioLoginController extends Controller
{
    public function redirect(Request $request)
    {
        $verifier = Str::random(64);
        $state = Str::random(40);
        $request->session()->put('studio_login', compact('verifier', 'state'));

        return redirect()->away(config('services.studio.url').'/oauth/authorize?'.http_build_query([
            'client_id' => config('services.studio.client_id'),
            'redirect_uri' => route('login.callback'),
            'response_type' => 'code',
            'scope' => 'cms:login',
            'state' => $state,
            'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
            'code_challenge_method' => 'S256',
        ]));
    }

    public function callback(Request $request)
    {
        $saved = $request->session()->pull('studio_login');
        if (! $saved || ! $request->filled('code') || ! hash_equals($saved['state'], (string) $request->query('state'))) {
            return to_route('login')->with('error', $request->query('error') === 'access_denied' ? 'Je hebt geen toestemming gegeven in Studio.' : 'Inloggen is niet gelukt. Probeer het opnieuw.');
        }

        $studio = config('services.studio.url');
        $token = Http::asForm()->acceptJson()->post($studio.'/oauth/token', [
            'grant_type' => 'authorization_code',
            'client_id' => config('services.studio.client_id'),
            'redirect_uri' => route('login.callback'),
            'code' => $request->query('code'),
            'code_verifier' => $saved['verifier'],
        ])->throw()->json('access_token');

        $me = Http::withToken($token)->acceptJson()->get($studio.'/api/cms/medewerker')->throw()->json();
        // Alleen Draad-medewerkers. Studio laat ook klanten inloggen (klantportaal); die horen hier niet.
        abort_unless(str_ends_with(strtolower((string) ($me['email'] ?? '')), '@draad.nu'), 403, 'Alleen voor medewerkers van Draad.');

        // ponytail: wachtwoord willekeurig; inloggen kan alleen via Studio.
        $user = User::firstOrCreate(['email' => $me['email']], ['name' => $me['name'] ?? $me['email'], 'password' => Str::random(40)]);
        $user->update(['name' => $me['name'] ?? $user->name]);
        Auth::login($user, remember: true);
        $request->session()->regenerate();

        return redirect()->intended('/');
    }
}
