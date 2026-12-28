type SubjectModel = {
  _id: { toString: () => string };
  name: string;
};

type SubjectSearchResult = {
  data: SubjectModel[];
  total: number;
};

export class SubjectMapper {
  toResponse(subject: SubjectModel) {
    return {
      _id: subject._id.toString(),
      name: subject.name,
    };
  }

  toSearchResponse(result: SubjectSearchResult) {
    const data = [];
    for (const subject of result.data) {
      data.push(this.toResponse(subject));
    }

    return { data, total: result.total };
  }
}
