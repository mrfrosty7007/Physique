import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.Key;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.util.Arrays;
import java.util.HexFormat;

public class ValidateAndroidSigning {
    private static final String EXPECTED_KEYSTORE_SHA256 =
            "28DC2B5C24F3F444824799F7B7D7D8CB38547ABB7DEAE8DF2C76B868D1413F8D";

    public static void main(String[] args) throws Exception {
        String pathValue = System.getenv("ANDROID_KEYSTORE_PATH");
        String storePasswordValue = System.getenv("ANDROID_KEYSTORE_PASSWORD");
        String keyPasswordValue = System.getenv("ANDROID_KEY_PASSWORD");
        String alias = System.getenv("ANDROID_KEY_ALIAS");

        if (pathValue == null || pathValue.isBlank()) {
            throw new IllegalStateException("ANDROID_KEYSTORE_PATH is missing.");
        }
        Path path = Path.of(pathValue);
        if (!Files.isRegularFile(path) || Files.size(path) == 0) {
            throw new IllegalStateException("Android keystore file is missing or empty.");
        }
        String actualKeystoreSha256 = HexFormat.of().withUpperCase()
                .formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(path)));
        if (!MessageDigest.isEqual(
                actualKeystoreSha256.getBytes(java.nio.charset.StandardCharsets.US_ASCII),
                EXPECTED_KEYSTORE_SHA256.getBytes(java.nio.charset.StandardCharsets.US_ASCII))) {
            throw new IllegalStateException(
                    "Decoded keystore differs from the original release keystore; replace ANDROID_KEYSTORE_BASE64.");
        }
        System.out.println("Decoded bytes match the original release keystore.");
        if (storePasswordValue == null || storePasswordValue.isEmpty()
                || keyPasswordValue == null || keyPasswordValue.isEmpty()
                || alias == null || alias.isBlank()) {
            throw new IllegalStateException("One or more Android signing environment variables are missing.");
        }

        char[] storePassword = storePasswordValue.toCharArray();
        char[] keyPassword = keyPasswordValue.toCharArray();
        KeyStore store = null;
        String format = null;

        try {
            for (String type : new String[] {"JKS", "PKCS12"}) {
                try (InputStream input = Files.newInputStream(path)) {
                    KeyStore candidate = KeyStore.getInstance(type);
                    candidate.load(input, storePassword);
                    store = candidate;
                    format = type;
                    break;
                } catch (Exception ignored) {
                    // Try the other supported format without logging exception details.
                }
            }
            if (store == null) {
                throw new IllegalStateException(
                        "Cannot open Android keystore: invalid JKS/PKCS12 data or incorrect store password.");
            }
            System.out.println("Android keystore opened successfully (" + format + ").");

            if (!store.containsAlias(alias)) {
                throw new IllegalStateException("Configured Android key alias is not present in the keystore.");
            }
            System.out.println("Configured Android key alias exists.");

            if (!store.isKeyEntry(alias)) {
                throw new IllegalStateException("Configured Android alias is not a private key entry.");
            }

            Key key;
            try {
                key = store.getKey(alias, keyPassword);
            } catch (Exception ignored) {
                throw new IllegalStateException(
                        "Cannot unlock the Android private key with the configured key password.");
            }
            if (!(key instanceof PrivateKey)) {
                throw new IllegalStateException("Configured Android alias does not contain a private key.");
            }
            System.out.println("Android private key password validated successfully.");
        } finally {
            Arrays.fill(storePassword, '\0');
            Arrays.fill(keyPassword, '\0');
        }
    }
}
