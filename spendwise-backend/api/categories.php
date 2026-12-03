<?php
// api/categories.php - JWT-Secured Category Management

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once 'jwt_helper.php';
ini_set('display_errors', 0);

$host = '127.0.0.1';
$db   = 'spendwise_db';
$user = 'root';
$pass = '';

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "DB Error"]);
    exit;
}

$userId = getAuthenticatedUserId();

if (!$userId) {
    http_response_code(401);
    echo json_encode(["status" => "error", "message" => "Unauthorized access."]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$catId  = $_GET['id'] ?? null;
$input  = json_decode(file_get_contents('php://input'), true);

// GET USER CATEGORIES
if ($method === 'GET') {
    $stmt = $pdo->prepare("SELECT id, name, monthly_limit AS `limit`, type FROM categories WHERE user_id = :user_id ORDER BY type, name");
    $stmt->execute([':user_id' => $userId]);
    $categories = $stmt->fetchAll();

    if (empty($categories)) {
        $stmt = $pdo->prepare("SELECT id, name, monthly_limit AS `limit`, type FROM categories WHERE user_id IS NULL ORDER BY type, name");
        $stmt->execute();
        $categories = $stmt->fetchAll();
    }

    echo json_encode(["status" => "success", "categories" => $categories]);
    exit;
}

// POST NEW CATEGORY
if ($method === 'POST') {
    $name  = trim($input['name'] ?? '');
    $limit = floatval($input['limit'] ?? 0);
    $type  = strtolower(trim($input['type'] ?? 'expense'));

    if (empty($name)) {
        echo json_encode(["status" => "error", "message" => "Category name required"]);
        exit;
    }

    $stmt = $pdo->prepare("INSERT INTO categories (name, monthly_limit, type, user_id) VALUES (:name, :limit, :type, :user_id)");
    $stmt->execute([':name' => $name, ':limit' => $limit, ':type' => $type, ':user_id' => $userId]);

    echo json_encode(["status" => "success", "message" => "Category created", "id" => $pdo->lastInsertId()]);
    exit;
}

// PUT BULK UPDATE CATEGORY LIMITS
if ($method === 'PUT') {
    $limits = $input['limits'] ?? [];

    $stmt = $pdo->prepare("UPDATE categories SET monthly_limit = :limit WHERE id = :id AND user_id = :user_id");
    foreach ($limits as $item) {
        $stmt->execute([
            ':limit'   => floatval($item['limit']),
            ':id'      => intval($item['id']),
            ':user_id' => $userId
        ]);
    }

    echo json_encode(["status" => "success", "message" => "Limits updated."]);
    exit;
}

// DELETE CATEGORY
if ($method === 'DELETE') {
    if (!$catId) {
        echo json_encode(["status" => "error", "message" => "Missing category ID"]);
        exit;
    }

    $updateTxns = $pdo->prepare("UPDATE transactions SET category_id = NULL WHERE category_id = :id AND user_id = :user_id");
    $updateTxns->execute([':id' => $catId, ':user_id' => $userId]);

    $stmt = $pdo->prepare("DELETE FROM categories WHERE id = :id AND user_id = :user_id");
    $stmt->execute([':id' => $catId, ':user_id' => $userId]);

    echo json_encode(["status" => "success", "message" => "Category deleted."]);
    exit;
}
?>