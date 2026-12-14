package com.unitycredit.member;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;

/**
 * Android Keystore-backed encrypted local vault for App Lock configuration and PBKDF2 PIN hashes.
 * Never stores plaintext PINs, passwords, or server tokens.
 */
public final class AppLockStore {
    private static final String PREFS_NAME = "unity_applock_vault";
    private static final String KEY_VAULT_PAYLOAD = "vault_enc";
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String VAULT_KEY_ALIAS = "unity_applock_vault_master_key";
    private static final String BIOMETRIC_KEY_ALIAS = "unity_applock_biometric_key";

    private static final int PBKDF2_ITERATIONS = 120_000;
    private static final int PBKDF2_KEY_BITS = 256;
    public static final int MAX_PIN_ATTEMPTS = 5;
    public static final long LOCKOUT_DURATION_MS = 60_000L;

    private static final String DEVICE = "unity_member_signing_v1";
    private final SharedPreferences prefs;

    private static KeyStore keyStore() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        return ks;
    }

    public static void forgetDevice() throws Exception {
        keyStore().deleteEntry(DEVICE);
    }

    public static boolean hasDevice() throws Exception {
        return keyStore().containsAlias(DEVICE);
    }

    public static String prepareDevice() throws Exception {
        KeyStore ks = keyStore();
        if (ks.containsAlias(DEVICE)) {
            java.security.PublicKey existingPublicKey = ks.getCertificate(DEVICE).getPublicKey();
            if (existingPublicKey != null) {
                return Base64.encodeToString(existingPublicKey.getEncoded(), Base64.NO_WRAP);
            }
        }

        KeyPairGenerator generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, KEYSTORE_PROVIDER);
        generator.initialize(new KeyGenParameterSpec.Builder(DEVICE, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256).build());
        return Base64.encodeToString(generator.generateKeyPair().getPublic().getEncoded(), Base64.NO_WRAP);
    }

    public static String sign(String message) throws Exception {
        Signature signature = Signature.getInstance("SHA256withECDSA");
        signature.initSign((PrivateKey) keyStore().getKey(DEVICE, null));
        signature.update(message.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(signature.sign(), Base64.NO_WRAP);
    }


    public AppLockStore(Context context) {
        this.prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private SecretKey getOrCreateVaultKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (ks.containsAlias(VAULT_KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(VAULT_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                VAULT_KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
        kg.init(spec);
        return kg.generateKey();
    }

    public synchronized SecretKey biometricKey(boolean enroll) throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (!enroll && !ks.containsAlias(BIOMETRIC_KEY_ALIAS)) {
            throw new android.security.keystore.KeyPermanentlyInvalidatedException();
        }
        if (ks.containsAlias(BIOMETRIC_KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(BIOMETRIC_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                BIOMETRIC_KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true)
                .setInvalidatedByBiometricEnrollment(true)
                .build();
        kg.init(spec);
        return kg.generateKey();
    }

    public synchronized JSONObject readVault() {
        String encoded = prefs.getString(KEY_VAULT_PAYLOAD, null);
        if (encoded == null || encoded.isEmpty()) {
            return new JSONObject();
        }
        try {
            byte[] combined = Base64.decode(encoded, Base64.NO_WRAP);
            if (combined.length < 13) return new JSONObject();
            byte[] iv = new byte[12];
            byte[] ciphertext = new byte[combined.length - 12];
            System.arraycopy(combined, 0, iv, 0, 12);
            System.arraycopy(combined, 12, ciphertext, 0, ciphertext.length);

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateVaultKey(), new GCMParameterSpec(128, iv));
            byte[] plain = cipher.doFinal(ciphertext);
            return new JSONObject(new String(plain, StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public synchronized void writeVault(JSONObject obj) throws Exception {
        byte[] plain = obj.toString().getBytes(StandardCharsets.UTF_8);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateVaultKey());
        byte[] iv = cipher.getIV();
        byte[] ciphertext = cipher.doFinal(plain);

        byte[] combined = new byte[iv.length + ciphertext.length];
        System.arraycopy(iv, 0, combined, 0, iv.length);
        System.arraycopy(ciphertext, 0, combined, iv.length, ciphertext.length);

        if (!prefs.edit().putString(KEY_VAULT_PAYLOAD, Base64.encodeToString(combined, Base64.NO_WRAP)).commit()) {
            throw new java.io.IOException("Cannot save secure storage");
        }
    }

    public static String generateSaltBase64() {
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        return Base64.encodeToString(salt, Base64.NO_WRAP);
    }

    public static String hashPin(String pin, String saltBase64) throws Exception {
        byte[] salt = Base64.decode(saltBase64, Base64.NO_WRAP);
        PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), salt, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS);
        try {
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            byte[] hash = skf.generateSecret(spec).getEncoded();
            return Base64.encodeToString(hash, Base64.NO_WRAP);
        } finally {
            spec.clearPassword();
        }
    }

    public static boolean verifyPinHash(String pin, String saltBase64, String expectedHashBase64) {
        try {
            String actual = hashPin(pin, saltBase64);
            byte[] a = Base64.decode(actual, Base64.NO_WRAP);
            byte[] b = Base64.decode(expectedHashBase64, Base64.NO_WRAP);
            return MessageDigest.isEqual(a, b);
        } catch (Exception e) {
            return false;
        }
    }
}
