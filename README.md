# rmfakecloud

> **About this copy.** This is a private, modified copy of [ddvk/rmfakecloud](https://github.com/ddvk/rmfakecloud),
> maintained by jacques-devOPS for a self-hosted setup. It is not the official project; report upstream
> issues to the upstream repository. Changes against upstream are listed below and tracked in this
> repository's issues. Licensed, like upstream, under the GNU AGPL v3 (see `LICENSE`).
>
> **Goal.** Everything upstream rmfakecloud does, kept working and tested on every tablet and firmware it
> supports, plus a better web interface, without bloat, and an easy switch for anyone already running upstream. See `ROADMAP.md`.
>
> **Changes in this copy** (full list in `CHANGELOG.md`)
> - Rendering of reMarkable firmware 3.x documents in the web UI: notebooks (`.rm` v6), typed text,
>   pen pressure, highlighter and text highlights on PDFs (`internal/rmscene`, `internal/storage/exporter`).
> - Library management: rename in place, move by drag and drop, trash with restore, actions on several items,
>   folders listed first.
> - Document viewer: toolbar with zoom, fit, rotate, one page / continuous / two pages, thumbnails,
>   properties panel; the document is downloaded in full before display.
> - Build version shown in the navigation bar.
> - Docker build pinned to Node 24 for the UI stage (Node 25+ no longer bundles corepack).
>
> **AI-assisted development.** Parts of the changes in this copy were written with the help of an AI
> assistant (Claude, by Anthropic). AI-assisted commits carry a `Co-Authored-By: Claude` trailer. All
> changes are reviewed, tested and merged by the maintainer, who is responsible for them. The code
> comes with no warranty, as stated in the licence.
>
> **Third-party code.** The `.rm` v6 parser in `internal/rmscene` is adapted from
> [rmc-go](https://github.com/joagonca/rmc-go) (MIT) and [rmscene](https://github.com/ricklupton/rmscene) (MIT);
> the text layout follows [Scrybbling-together/rmc](https://github.com/scrybbling-together/rmc) (MIT).
> See `internal/rmscene/NOTICE.md`.

This is a replacement of the cloud, in case you want to sync/backup your files and have full control of the hosting environment.

See the [project documentation](https://ddvk.github.io/rmfakecloud/) for setup and configuration.

## Supported Devices

| Device               | Is Supported |
| -------------------- | ------------ |
| reMarkable 1         | ✅           |
| reMarkable 2         | ✅           |
| reMarkable Paper Pro | ✅           |
| reMarkable Paper Pro Move | ✅           |
| reMarkable Paper Pure| ✅           |

The current release of rmfakecloud supports file synchronization up to **reMarkable software 3.27.1**. Newer releases have not been tested yet.

See the [documentation](https://ddvk.github.io/rmfakecloud/remarkable/setup/) for how to setup your device to use rmfakecloud.


## Feature Parity With Official Cloud

| Features | Supported | Notes |
| -------- | --------- | ----- |
| File synchronization (1.0) | ✅ |  |
| File synchronization (1.5, 2, 3, 4) | ✅ |  |
| [Send document by email](https://ddvk.github.io/rmfakecloud/install/configuration/#email-settings) | ✅ |  |
| [Handwriting recognition](https://ddvk.github.io/rmfakecloud/install/configuration/#handwriting-recognition) | ✅ |  |
| Handwriting search | ❌ |  |
| [Screen sharing](https://ddvk.github.io/rmfakecloud/install/configuration/#screen-sharing) | ✅ |  |
| [Storage integrations](https://ddvk.github.io/rmfakecloud/usage/integrations/) | ✅ |  |
| Integration with Dropbox | 🟡 | [WIP](https://github.com/ddvk/rmfakecloud/blob/master/internal/integrations/dropbox.go) |
| Integration with Google Drive | 🟡 | [WIP](https://github.com/ddvk/rmfakecloud/pull/241) |
| Integration with OneDrive | ❌ |  |
| Integration with WebDAV | ✅ | Nextcloud, Owncloud, ... |
| Integration with FTP | ✅ |  |
| Messaging integrations | ✅ |  |
| [Messaging integration through webhook](https://ddvk.github.io/rmfakecloud/usage/integrations/#messaging-webhook) | ✅ |  |
| Calendar integration | ✅ | ICS currently supported
| Messaging integration to Slack | 🟡 | Not directly, use a webhook with zapier/make/n8n |
| Archive document to cloud | 🟡 | It works but the information is not saved |
| [Passcode (PIN) reset](https://ddvk.github.io/rmfakecloud/usage/passcode-reset/) | ✅ | reMarkable 1 / reMarkable 2 only |
| Document rendering in web interface | ❌ | [WIP](https://github.com/ddvk/rmfakecloud/issues/255) |


## Breaking Changes

- For SW >= 3.15 `STORAGE_URL` should not be set (or only https://some.ho.st without a port should be used)
- after v0.0.3 the files in `/data` will have to be manually moved to the user that will be created
- with v0.0.5 the new diff sync15 is added as an option, in order to use it modify the user with `setuser -u user -s`
  or modify the profile and add `sync15:true`
  a full resync will be needed (the tablet will do it), the old files are kept as they were and everything is put in a new directory

## Development

run `./dev.sh` which should start the UI and backend

### Caveats/ WARNING

- (applies when you don't have security, version <= 0.0.3) connecting to the api will delete all your files, unless you mark them as not synced `synced:false` prior to syncing (advisable just to disconnect, reconnect the cloud)
- **if you delete files from the users directory** on the host, on the next sync those will be deleted from the device
- if you delete the whole user directory (by mistake) on the host, you should disconnect the cloud from the device and reconnect it
- after an official update, the proxy and hosts file changes will be removed, the tablet will automatically disconnect from the cloud (by sending an invalid token to the official cloud and getting 403)
  just reinstall the proxy and reconnect to your cloud

## Troubleshooting
- check the connectivity between the tablet and the host:
    ping my.remarkable.com (should be localhost)
    ping local.remarkable.com (should be localhost)
    ping thehostpc
    wget -qO- http://host:3000 (or relevant ports, should get Working...)
    wget -qO- https://local.appspot.com (should get Working...)

- check that the proxy is running and certs are installed:
    ```
    echo Q | openssl s_client -connect localhost:443  -verify_hostname local.appspot.com -CAfile /etc/ssl/certs/ca-certificates.crt 2>&1 | grep Verify
    ```
    You should see: *Verify return code: 0 (ok)*

- if both (host and tablet) are on a wifi make sure "Client Isolation" is not activated on the AP

- check if the proxy is configured correctly
    ```
    systemctl status proxy

    #or

    journalctl -u proxy
    ```
- check whether the CA cert was installed correctly
    when doing `update-ca-certificates` there should have been `1 added`
    check the logs

- check xochitls's logs, stop the service, start manually with more logging
    ```
    systemctl stop xochitl
    QT_LOGGING_RULES=rm.network.*=true xochitl | grep -A3 QUrl

    ```
    if you see *SSL Handshake failed* then something is wrong with the certs
- check sync logs
   ```
   journalctl -u rm-sync
   ```
