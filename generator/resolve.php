<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function http_get(string $url): array {
    if (!function_exists('curl_init')) {
        respond(503, ['error' => 'curl_required']);
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 25,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; wmkrix-link-resolver/1.0)',
        CURLOPT_ENCODING => '',
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => ['Accept: application/json, text/html;q=0.9, */*;q=0.8']
    ]);
    $body = curl_exec($ch);
    $error = curl_error($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $effectiveUrl = (string) curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
    curl_close($ch);
    if ($body === false) {
        respond(502, ['error' => 'upstream_error', 'detail' => $error]);
    }
    return [$status, (string) $body, $effectiveUrl];
}

$input = json_decode((string) file_get_contents('php://input'), true);
$url = trim((string) (($input['url'] ?? null) ?: ($_POST['url'] ?? '')));
if ($url === '' || filter_var($url, FILTER_VALIDATE_URL) === false) {
    respond(400, ['error' => 'invalid_url']);
}
$parts = parse_url($url);
$scheme = strtolower((string) ($parts['scheme'] ?? ''));
$host = strtolower((string) ($parts['host'] ?? ''));
if (!in_array($scheme, ['http', 'https'], true) || isset($parts['user']) || isset($parts['pass'])) {
    respond(400, ['error' => 'invalid_url']);
}

$yandexHosts = ['disk.yandex.ru', 'disk.yandex.com', 'disk.360.yandex.ru', 'yadi.sk'];
if (in_array($host, $yandexHosts, true)) {
    $api = 'https://cloud-api.yandex.net/v1/disk/public/resources/download?public_key=' . rawurlencode($url);
    [$status, $body] = http_get($api);
    $data = json_decode($body, true);
    if ($status < 200 || $status >= 300 || !is_array($data) || empty($data['href'])) {
        respond(502, ['error' => 'yandex_not_resolved']);
    }
    $href = (string) $data['href'];
    if (strtolower((string) parse_url($href, PHP_URL_SCHEME)) !== 'https') {
        respond(502, ['error' => 'invalid_upstream_link']);
    }
    respond(200, ['provider' => 'yandex', 'url' => $href, 'temporary' => true]);
}

if ($host !== 'cloud.mail.ru') {
    respond(400, ['error' => 'provider_not_allowed']);
}

$path = (string) ($parts['path'] ?? '');
$segments = array_values(array_filter(explode('/', trim($path, '/')), static fn($v) => $v !== ''));
if (count($segments) < 3 || strtolower(rawurldecode($segments[0])) !== 'public') {
    respond(400, ['error' => 'mailru_public_file_required']);
}
$publicId = rawurldecode($segments[1]);
$fileId = rawurldecode($segments[2]);
if ($publicId === '' || $fileId === '') {
    respond(400, ['error' => 'mailru_public_file_required']);
}

[$status, $html, $effectiveUrl] = http_get($url);
$effectiveHost = strtolower((string) parse_url($effectiveUrl, PHP_URL_HOST));
if ($effectiveHost !== 'cloud.mail.ru' && !str_ends_with($effectiveHost, '.cloud.mail.ru')) {
    respond(502, ['error' => 'mailru_redirect_rejected']);
}
if ($status < 200 || $status >= 400) {
    respond(502, ['error' => 'mailru_page_unavailable']);
}
$start = strpos($html, 'weblink_get');
$searchArea = $start === false ? $html : substr($html, $start, 12000);
if (!preg_match('~"url"\s*:\s*"([^"]+)"~s', $searchArea, $match)) {
    respond(502, ['error' => 'mailru_not_resolved']);
}
$base = json_decode('"' . $match[1] . '"', true);
if (!is_string($base) || !preg_match('~^https://[a-z0-9.-]+\.cloud\.mail\.ru/~i', $base)) {
    respond(502, ['error' => 'mailru_not_resolved']);
}
$basePath = (string) parse_url($base, PHP_URL_PATH);
$suffix = '/' . rawurlencode($publicId) . '/' . rawurlencode($fileId);
if (str_ends_with(rtrim($basePath, '/'), $suffix)) {
    $direct = $base;
} else {
    $direct = rtrim($base, '/') . $suffix;
}
respond(200, ['provider' => 'mailru', 'url' => $direct, 'temporary' => true]);
