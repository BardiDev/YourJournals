# Protecting Daybook files

## Encrypted backups

Open **Settings → Encrypted backup → Export encrypted JSON**. Choose a unique passphrase of at least 12 characters and save it in a password manager. Daybook creates the encrypted file in your browser. The backup passphrase is separate from the Daybook sign-in password. Losing it means losing access to that encrypted export. Exchange secrets and sign-in credentials are excluded from JSON exports.

To restore, select the JSON file under **Settings → Restore**, enter its backup passphrase, and confirm the replacement after it unlocks. Previously exported plain JSON files use the same file picker. An encrypted export can be tested by restoring it in a separate, empty Daybook workspace.

The version 1 file uses AES-256-GCM with a 128-bit tag and a random 96-bit IV. PBKDF2-HMAC-SHA-256 derives the key with 600,000 iterations and a fresh 16-byte salt for every export. Authentication covers the ciphertext and format context. [Web Crypto AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) · [PBKDF2 work factors](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2)

## Encrypting local Windows files

**Settings → Windows file encryption (EFS) → Check status** reads the actual Windows encryption flag on the data directory, files and subdirectories. It reports partial protection separately. It cannot verify drive encryption such as BitLocker. Access while signed into the Windows account that holds the EFS key remains transparent to Daybook and other programs running as that user. [Microsoft EFS overview](https://learn.microsoft.com/en-us/windows/win32/fileio/file-encryption)

The portable Windows package includes **Protect-DaybookData.ps1**. Open PowerShell in the folder containing Daybook.exe. The script runs under your own Windows account. Its default invocation only reports status.

~~~powershell
.\Protect-DaybookData.ps1
~~~

1. Create an encrypted JSON backup. To preserve exchange credentials for a full migration, keep a separate protected copy of the complete data directory after closing Daybook. Store copies away from the original disk.
2. Choose **Exit Daybook** in the notification area and close any other Daybook server using this directory. Use a Windows edition and local NTFS volume that support EFS.
3. Attach a recovery drive that will be accessible without this Windows profile. In the example below, replace the recovery path with a new filename on that drive. Run the command only when ready to protect this workspace. The script requires Windows PowerShell 5.1 or later.
4. Windows prompts for a password to protect the exported EFS certificate and private key. Store this password and the PFX safely. The script exports and checks the presence of the PFX before encrypting existing data. It verifies the encryption flag on each directory and file afterward. Custom data locations can be supplied with `-DataDirectory`.

~~~powershell
.\Protect-DaybookData.ps1 -Protect -RecoveryBasePath 'E:\Backup\Daybook-EFS'
~~~

To recover copied EFS files under a replacement Windows profile, import the PFX, including its private key, into the current user's Personal certificate store and enter the PFX password. Test recovery on a separate Windows profile using a disposable EFS-encrypted sample before relying on your recovery copy. Retain the previous certificates for any files encrypted under older keys. Once the files are readable, Daybook can reopen the recovered data directory. Windows policy may restrict EFS or private-key export. Read the script's completion message and check the folder status after any interruption. [Microsoft cipher reference](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cipher)

Existing plain exports, files copied to other volumes, and old backups each need their own protection. The script covers the selected Daybook data directory.

## راهنمای کوتاه

در **تنظیمات ← پشتیبان رمزگذاری‌شده** یک گذرواژهٔ جداگانه انتخاب کنید و آن را در مدیر رمزهای خود نگه دارید. برای بازیابی، فایل JSON را از بخش **بازیابی** انتخاب کنید، گذرواژهٔ پشتیبان را وارد کنید و سپس جایگزینی داده‌ها را تأیید کنید.

وضعیت واقعی EFS پوشهٔ داده را از **تنظیمات ← رمزگذاری فایل‌های ویندوز ← بررسی وضعیت** ببینید. پیش از اجرای دستور حفاظت، یک پشتیبان رمزگذاری‌شده بگیرید، از منوی کنار ساعت ویندوز برنامه را ببندید و مسیر یک حافظهٔ جداگانه را برای فایل PFX تعیین کنید. پس از تعویض ویندوز، فایل PFX و گذرواژهٔ آن برای خواندن فایل‌های EFS لازم است. گذرواژهٔ پشتیبان JSON و گذرواژهٔ PFX را جداگانه نگه دارید.
