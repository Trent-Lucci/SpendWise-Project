<?php
// api/jwt_helper.php - Native PHP JWT Generation & Verification Helper

define('JWT_SECRET_KEY', 'spendwise_super_secret_key_2026_x7a9!'); // Secret key for signing

function base64UrlEncode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode($data) {
    return base64_decode(strtr($data, '-_', '+/') . str_repeat('=', (4 - strlen($data) % 4) % 4));
}

// Generate JWT Token
function generateJWT($userId, $email, $name) {
    $header = json_encode(['alg' => 'HS256', 'typ' => 'JWT']);
    
    $payload = json_encode([
        'user_id' => (int)$userId,
        'email'   => $email,
        'name'    => $name,
        'iat'     => time(),
        'exp'     => time() + (24 * 60 * 60) // Expires in 24 hours
    ]);

    $base64UrlHeader  = base64UrlEncode($header);
    $base64UrlPayload = base64UrlEncode($payload);

    $signature = hash_hmac('sha256', $base64UrlHeader . "." . $base64UrlPayload, JWT_SECRET_KEY, true);
    $base64UrlSignature = base64UrlEncode($signature);

    return $base64UrlHeader . "." . $base64UrlPayload . "." . $base64UrlSignature;
}

// Verify JWT Token & Return Decoded Payload
function verifyJWT($jwt) {
    if (empty($jwt)) return null;

    $tokenParts = explode('.', $jwt);
    if (count($tokenParts) !== 3) return null;

    $header    = $tokenParts[0];
    $payload   = $tokenParts[1];
    $signature = $tokenParts[2];

    // Re-generate signature to verify integrity
    $validSignature = base64UrlEncode(hash_hmac('sha256', $header . "." . $payload, JWT_SECRET_KEY, true));

    if (!hash_equals($validSignature, $signature)) {
        return null; // Signature mismatch / tampered token
    }

    $decodedPayload = json_decode(base64UrlDecode($payload), true);

    // Check expiration timestamp
    if (isset($decodedPayload['exp']) && $decodedPayload['exp'] < time()) {
        return null; // Token expired
    }

    return $decodedPayload;
}

// Helper to extract Bearer Token from HTTP Authorization Header
function getAuthenticatedUserId() {
    $headers = null;
    
    if (isset($_SERVER['Authorization'])) {
        $headers = trim($_SERVER["Authorization"]);
    } elseif (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $headers = trim($_SERVER["HTTP_AUTHORIZATION"]);
    } elseif (function_exists('apache_request_headers')) {
        $requestHeaders = apache_request_headers();
        $requestHeaders = array_combine(array_map('ucwords', array_keys($requestHeaders)), array_values($requestHeaders));
        if (isset($requestHeaders['Authorization'])) {
            $headers = trim($requestHeaders['Authorization']);
        }
    }

    if (!empty($headers) && preg_match('/Bearer\s(\S+)/i', $headers, $matches)) {
        $payload = verifyJWT($matches[1]);
        if ($payload && isset($payload['user_id'])) {
            return (int)$payload['user_id'];
        }
    }

    // Fallback query parameter check for file downloads (export_csv.php)
    if (isset($_GET['token'])) {
        $payload = verifyJWT($_GET['token']);
        if ($payload && isset($payload['user_id'])) {
            return (int)$payload['user_id'];
        }
    }

    return null;
}
?>