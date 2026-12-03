<?php
require_once 'db_connect.php';

$rawInput = file_get_contents("php://input");
$data = json_decode($rawInput, true);

$action = $data['action'] ?? '';
$email = $data['email'] ?? '';
$password = $data['password'] ?? '';

if (empty($email) || empty($password)) {
    echo json_encode(["status" => "error", "message" => "Email and password are required."]);
    exit();
}

try {
    if ($action === 'register') {
        $fullName = $data['full_name'] ?? 'User';

        $check = $pdo->prepare("SELECT id FROM users WHERE email = :email LIMIT 1");
        $check->execute([':email' => $email]);
        if ($check->rowCount() > 0) {
            echo json_encode(["status" => "error", "message" => "Email already exists."]);
            exit();
        }

        $hashedPassword = password_hash($password, PASSWORD_BCRYPT);
        $stmt = $pdo->prepare("INSERT INTO users (full_name, email, password) VALUES (:full_name, :email, :password)");
        $stmt->execute([
            ':full_name' => $fullName,
            ':email' => $email,
            ':password' => $hashedPassword
        ]);

        $userId = $pdo->lastInsertId();

        // ADDED: Return full_name so React can display it
        echo json_encode([
            "status" => "success",
            "message" => "Account created successfully",
            "user_id" => (int)$userId,
            "full_name" => $fullName,
            "token" => "dummy_token_" . $userId
        ]);

    } else {
        $stmt = $pdo->prepare("SELECT id, full_name, email, password FROM users WHERE email = :email LIMIT 1");
        $stmt->execute([':email' => $email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user && password_verify($password, $user['password'])) {
            
            // ADDED: Return full_name so React can display it
            echo json_encode([
                "status" => "success",
                "message" => "Login successful",
                "user_id" => (int)$user['id'],
                "full_name" => $user['full_name'], 
                "token" => "dummy_token_" . $user['id']
            ]);
        } else {
            echo json_encode(["status" => "error", "message" => "Invalid email or password."]);
        }
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Database error: " . $e->getMessage()]);
}
?>