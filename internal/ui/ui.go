package ui

import (
	"io"
	"io/fs"
	"net/http"
	"path"
	"time"

	"github.com/ddvk/rmfakecloud/internal/app/hub"
	"github.com/ddvk/rmfakecloud/internal/app/passcodestore"
	"github.com/ddvk/rmfakecloud/internal/common"
	"github.com/ddvk/rmfakecloud/internal/config"
	"github.com/ddvk/rmfakecloud/internal/doorway"
	"github.com/ddvk/rmfakecloud/internal/messages"
	"github.com/ddvk/rmfakecloud/internal/screenshare"
	"github.com/ddvk/rmfakecloud/internal/storage"
	"github.com/ddvk/rmfakecloud/internal/storage/models"
	"github.com/ddvk/rmfakecloud/internal/ui/viewmodel"
	webui "github.com/ddvk/rmfakecloud/ui"
	"github.com/gin-gonic/gin"
)

type backend interface {
	GetDocumentTree(uid string) (tree *viewmodel.DocumentTree, err error)
	Export(uid, doc, exporttype string, opt storage.ExportOption) (stream io.ReadCloser, err error)
	DocumentInfo(uid, docID string) (*models.DocInfo, error)
	CreateDocument(uid, name, parent string, stream io.Reader) (doc *storage.Document, err error)
	CreateFolder(uid, name, parent string) (doc *storage.Document, err error)
	// UpdateDocuments renames (one id) and/or moves documents; nil leaves a field unchanged
	UpdateDocuments(uid string, ids []string, name, parent *string) (err error)
	// DeleteDocuments removes items in the trash for good, with the contents of folders
	// among them; items outside the trash are refused
	DeleteDocuments(uid string, ids []string) (err error)
	// EmptyTrash removes everything in the trash for good
	EmptyTrash(uid string) (err error)
	Sync(uid string)
}
type codeGenerator interface {
	NewCode(string) (string, error)
}

type documentHandler interface {
	CreateDocument(uid, name, parent string, stream io.Reader) (doc *storage.Document, err error)
	CreateFolder(uid, name, parent string) (doc *storage.Document, err error)
	GetAllMetadata(uid string) (documents []*messages.RawMetadata, err error)
	ExportDocument(uid, id, format string, exportOption storage.ExportOption) (stream io.ReadCloser, err error)
	GetMetadata(uid, id string) (*messages.RawMetadata, error)
	UpdateMetadata(uid string, r *messages.RawMetadata) error
	RemoveDocument(uid, docid string) error
}

type blobHandler interface {
	GetCachedTree(uid string) (tree *models.HashTree, err error)
	CreateBlobDocument(uid, name, parent string, reader io.Reader) (doc *storage.Document, err error)
	UpdateBlobDocuments(uid string, ids []string, name, parent *string) (err error)
	DeleteBlobDocuments(uid string, ids []string) (err error)
	EmptyBlobTrash(uid string) (err error)
	CreateBlobFolder(uid, name, parent string) (doc *storage.Document, err error)
	Export(uid, docid string) (io.ReadCloser, error)
	ExportRmDoc(uid, docid string) (io.ReadCloser, error)
	DocumentInfo(uid, docid string) (*models.DocInfo, error)
	// PageSource opens a stored document for display (internal/doorway)
	PageSource(uid, docid string) (doorway.PageSource, error)
	// PageSources opens every document of the library at one moment, for display
	PageSources(uid string) ([]doorway.PageSource, error)
	// DisplayCopies is where display keeps what it made for the user (doorway.CopyStore)
	DisplayCopies(uid string) doorway.CopyStore
}

type notificationHub interface {
	Deleted(uid, docID string) error
	Added(uid, docID string) error
	Updated(uid, docID string) error
	Sync(uid string) error
}

type mqttBridge interface {
	PublishSignaling(userID, clientID string, payload []byte)
	HasConnectedClient(userID string) bool
}

// ReactAppWrapper encapsulates an app
type ReactAppWrapper struct {
	fs            http.FileSystem
	prefix        string
	cfg           *config.Config
	userStorer    storage.UserStorer
	codeConnector codeGenerator
	h             *hub.Hub
	passcodeStore passcodestore.Store
	backends      map[common.SyncVersion]backend
	roomManager   *screenshare.RoomManager
	mqtt          mqttBridge
	positions     viewerPositionStore
	uiSettings    uiSettingsStore
}

// hack for serving index.html on /
const indexReplacement = "/default"
const jsBuildFolder = "dist"

// New Create a React app
func New(cfg *config.Config,
	userStorer storage.UserStorer,
	codeConnector codeGenerator,
	h *hub.Hub,
	pcStore passcodestore.Store,
	docHandler documentHandler,
	blobHandler blobHandler,
	roomManager *screenshare.RoomManager,
	mqttBroker mqttBridge,
	positions viewerPositionStore,
	uiSettings uiSettingsStore) *ReactAppWrapper {

	sub, err := fs.Sub(webui.Assets, jsBuildFolder)
	if err != nil {
		panic("not embedded?")
	}
	backend15 := &backend15{
		blobHandler: blobHandler,
		h:           h,
	}
	backend10 := &backend10{
		documentHandler: docHandler,
		hub:             h,
	}
	staticWrapper := ReactAppWrapper{
		fs:            common.NewLastModifiedFS(http.FS(sub), time.Now()),
		prefix:        "/assets",
		cfg:           cfg,
		userStorer:    userStorer,
		codeConnector: codeConnector,
		h:             h,
		passcodeStore: pcStore,
		backends: map[common.SyncVersion]backend{
			common.Sync10: backend10,
			common.Sync15: backend15,
		},
		roomManager: roomManager,
		mqtt:        mqttBroker,
		positions:   positions,
		uiSettings:  uiSettings,
	}
	go staticWrapper.removeUnusedCopies()
	return &staticWrapper
}

// Open opens a file from the fs (virtual)
func (w ReactAppWrapper) Open(filepath string) (http.File, error) {
	fullpath := filepath
	//index.html hack
	if filepath != indexReplacement {
		fullpath = path.Join(w.prefix, filepath)
	} else {
		fullpath = "/index.html"
	}
	f, err := w.fs.Open(fullpath)
	return f, err
}
func badReq(c *gin.Context, message string) {
	c.AbortWithStatusJSON(http.StatusBadRequest, viewmodel.NewErrorResponse(message))
}
