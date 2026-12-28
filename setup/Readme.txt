FIRST COMMERCE | Migrating one screen
Windows 10/11, Windows OpenSSH Client, Raspberry Pi Imager and a card reader.
Extract the whole ZIP locally. Use the same Windows administrator account
throughout. Never accept a Windows prompt to format, initialize or repair.

1. Label the Pi and its card. Shut down the Pi before removing the card.
Disconnect other external storage. Run Start.cmd and choose 1. Allow elevation.
You need the full capacity of the card plus 1 GB free on the Windows drive.
Keep the reader connected until all three checks pass. If any check fails,
stop and keep the original. A .partial file is not a verified backup.

2. Choose 5. Copy both the .img and .sha256 to separate secure storage.
They may contain Wi-Fi and account credentials. Disconnect that storage.
Verification checks bytes, not bootability. Keep Yodeck active and paired
until migration is proven. If rollback is critical, test on a spare card.

3. Choose 2 and select this card's verified image. Follow the instructions
in the console. In Imager select only the matching card. The wizard cannot
check the target you select inside Imager. Leave verification enabled.
Use a unique hostname per Pi. Use a strong unique Pi password.

4. Boot the new card and use option 3 on the same network with internet.
Enter the login you created in Imager. Select a physical screen in the
portal and publish. Paste its private pairing token only at the hidden
installer prompt. Reboot. Check playback, audio, live switching and a
second unattended boot before moving to the next screen.

Rollback erases the new setup. Shut down, insert the matching card in the
reader and choose 4. In Imager use the exact same original .img as the
one you verified. Skip customization, verify, then boot in its original Pi.
