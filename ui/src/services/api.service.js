import constants from "../common/constants";
import { forgetSettings } from "../layout/store";
import { jwtDecode } from "jwt-decode";

class ApiServices {
  header() {
    return {
      "Content-Type": "application/json",
    };
  }
  checkLogin() {
    if (localStorage.getItem("currentUser")) {
      return fetch(`${constants.ROOT_URL}/`, {
        method: "HEAD",
      }).then(handleError);
    }
  }
  login(loginData) {
    return fetch(`${constants.ROOT_URL}/login`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify(loginData),
    })
      .then((r) => {
        if (!r.ok) {
          throw new Error(r.statusText);
        }
        return r.text();
      })
      .then((text) => {
        let user = jwtDecode(text);
        localStorage.setItem("currentUser", JSON.stringify(user));
        localStorage.setItem("authToken", text);
        return user;
      });
  }
  logout() {
    removeUser();
    forgetSettings(); // the next user of this browser never sees them (LAB step 5g)
    fetch(`${constants.ROOT_URL}/logout`);
  }

  upload(parent, files) {
    const formData = new FormData();
    formData.append("parent", parent);
    files.forEach((f) => {
      // file extensions which are not lowecase break the upload

      // set the file extension to be lower case
      let sub = f.name.split(".")
      const ext = sub[sub.length - 1].toLowerCase()
      sub.pop()
      sub.push(ext)

      // copy file data to new (lowecase) file
      const newFile = new File([f], sub.join("."), {type: f.type});
      formData.append("file", newFile);
    });

    return fetch(`${constants.ROOT_URL}/documents/upload`, {
      method: "POST",
      body: formData,
    }).then(async (r) => {
      if (r.status === 409) {
        const body = await r.json();
        const err = new Error(body.error);
        err.status = 409;
        err.docId = body.docId;
        throw err;
      }
      if (!r.ok) {
        const body = await r.json();
        throw new Error(body.error || r.statusText);
      }
      return r.json();
    });
  }

  listPasscodeResets() {
    return fetch(`${constants.ROOT_URL}/passcode/resets`, {
      method: "GET",
      headers: this.header(),
    }).then((r) => {
      handleError(r);
      return r.json();
    });
  }
  approvePasscodeReset(uuid) {
    return fetch(`${constants.ROOT_URL}/passcode/resets/${uuid}/approve`, {
      method: "POST",
      headers: this.header(),
    }).then((r) => handleError(r));
  }
  dismissPasscodeReset(uuid) {
    return fetch(`${constants.ROOT_URL}/passcode/resets/${uuid}`, {
      method: "DELETE",
      headers: this.header(),
    }).then((r) => handleError(r));
  }

  resetPassword(resetPasswordForm) {
    return fetch(`${constants.ROOT_URL}/profile`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify({
        ...resetPasswordForm,
      }),
    });
  }

  listDocument() {
    return fetch(`${constants.ROOT_URL}/documents`, {
      method: "GET",
      headers: this.header(),
    }).then((r) => {
      handleError(r);
      return r.json();
    });
  }
  getCode() {
    return fetch(`${constants.ROOT_URL}/newcode`, {
      method: "GET",
      headers: this.header(),
    }).then((r) => {
      handleError(r);
      return r.json();
    });
  }

  // changes: { name } and/or { parentId } ("" = My Files, "trash" = Trash)
  updateDocuments(ids, changes) {
    return fetch(`${constants.ROOT_URL}/documents`, {
      method: "PUT",
      headers: this.header(),
      body: JSON.stringify({ documentIds: ids, ...changes }),
    }).then((r) => handleError(r));
  }
  // removes documents for good, with the contents of folders among them
  deleteDocuments(ids) {
    return fetch(`${constants.ROOT_URL}/documents/delete`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify({ documentIds: ids }),
    }).then((r) => handleError(r));
  }
  // the web viewer's last page in a document (#162): 0 when none is kept
  getViewerPosition(id) {
    return fetch(`${constants.ROOT_URL}/documents/${id}/position`, { headers: this.header() })
      .then((r) => (r.ok ? r.json() : { page: 0 }))
      .then((b) => b.page || 0)
      .catch(() => 0);
  }
  // the page list of a document (design DC): { byPage, pages }. byPage false, also when
  // the request fails: the viewer then loads the export, as it always did
  getPageList(id) {
    return fetch(`${constants.ROOT_URL}/documents/${id}/pages`, { headers: this.header() })
      .then((r) => (r.ok ? r.json() : { byPage: false }))
      .catch(() => ({ byPage: false }));
  }
  // the address of one page of the page list, as its own PDF (a display copy). One address,
  // one picture: the browser may keep the answer
  pageUrl(id, entry) {
    return `${constants.ROOT_URL}/documents/${id}/pages/${entry.id}?v=${entry.version}`;
  }
  setViewerPosition(id, page) {
    return fetch(`${constants.ROOT_URL}/documents/${id}/position`, {
      method: "PUT",
      headers: this.header(),
      body: JSON.stringify({ page }),
      keepalive: true,
    }).catch(() => {});
  }
  emptyTrash() {
    return fetch(`${constants.ROOT_URL}/trash`, {
      method: "DELETE",
      headers: this.header(),
    }).then((r) => handleError(r));
  }
  // the properties of a document (the viewer's properties panel)
  metadata(id) {
    return fetch(`${constants.ROOT_URL}/documents/${id}/metadata`, {
      method: "GET",
    }).then((r) => (r.ok ? r.json() : handleError(r)));
  }
  download(id, exportType) {
    let url = `${constants.ROOT_URL}/documents/${id}`;
    if (exportType) url += `?type=${exportType}`;
    return fetch(url, {
      method: "GET",
    }).then((r) => {
      handleError(r);
      return r.blob();
    });
  }

  createFolder(data) {
    return fetch(`${constants.ROOT_URL}/folders`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify(data),
    }).then((r) => {
      handleError(r);
      return r.json();
    });
  }
  updateuser(usr) {
    return fetch(`${constants.ROOT_URL}/users`, {
      method: "PUT",
      headers: this.header(),
      body: JSON.stringify(usr),
    }).then((r) => handleError(r));
  }
  createuser(usr) {
    return fetch(`${constants.ROOT_URL}/users`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify(usr),
    }).then((r) => handleError(r));
  }
  deleteuser(userid) {
    return fetch(`${constants.ROOT_URL}/users/${userid}`, {
      method: "DELETE",
      headers: this.header(),
    }).then((r) => handleError(r));
  }

  listintegration() {
    return fetch(`${constants.ROOT_URL}/integrations`, {
      method: "GET",
      headers: this.header(),
    }).then((r) => {
      handleError(r);
      return r.json();
    });
  }
  updateintegration(integration) {
    return fetch(`${constants.ROOT_URL}/integrations/${integration.id}`, {
      method: "PUT",
      headers: this.header(),
      body: JSON.stringify(integration),
    }).then((r) => handleError(r));
  }
  createintegration(integration) {
    return fetch(`${constants.ROOT_URL}/integrations`, {
      method: "POST",
      headers: this.header(),
      body: JSON.stringify(integration),
    }).then((r) => handleError(r));
  }
  deleteintegration(integrationid) {
    return fetch(`${constants.ROOT_URL}/integrations/${integrationid}`, {
      method: "DELETE",
      headers: this.header(),
    }).then((r) => handleError(r));
  }
}

function removeUser(){
  localStorage.removeItem("currentUser");
  localStorage.removeItem("authToken");
}
function handleError(r) {
  if (!r.ok) {
    if (r.status === 401) {
      removeUser();
      window.location.reload(true);
      return
    }
    if (r.headers.get("Content-Type").startsWith("application/json")) {
      return r.json().then(d => {throw new Error(d.error)});
    }
    if (r.status === 400) {
      return r.text().then(text => {throw new Error(text)})
    }
    return Promise.reject(r.status)
  }
}

const apiServices = new ApiServices()
export default apiServices
