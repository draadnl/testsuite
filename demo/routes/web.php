<?php

use App\Http\Controllers\RunController;
use App\Http\Controllers\StudioLoginController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/login', [StudioLoginController::class, 'redirect'])->name('login');
    Route::get('/auth/studio/callback', [StudioLoginController::class, 'callback'])->name('login.callback');
});

Route::middleware('auth')->group(function () {
    Route::get('/', [RunController::class, 'create'])->name('home');
    Route::get('/tests', [RunController::class, 'index'])->name('runs.index');
    Route::post('/tests', [RunController::class, 'store'])->name('runs.store');
    Route::get('/tests/{run}', [RunController::class, 'show'])->name('runs.show');
    Route::delete('/tests/{run}', [RunController::class, 'destroy'])->name('runs.destroy');
    Route::get('/tests/{run}/rapport.pdf', [RunController::class, 'pdf'])->name('runs.pdf');
    Route::get('/tests/{run}/werklijst.csv', [RunController::class, 'csv'])->name('runs.csv');
    Route::post('/tests/{run}/opnieuw', [RunController::class, 'retry'])->name('runs.retry');
    Route::post('/tests/{run}/uitzonderingen', [RunController::class, 'except'])->name('runs.except');
    Route::delete('/tests/{run}/uitzonderingen/{ids}', [RunController::class, 'unexcept'])->where('ids', '[0-9,]+')->name('runs.unexcept');
});
